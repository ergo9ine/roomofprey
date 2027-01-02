// @ts-check
/* RoP2 title — split module: geometry.js. See ../title.js facade for the full native-source notes. */

/**
 * @typedef {{ W: number, H: number, CX: number, CY: number }} TitleLcd - live _lcdG quad.
 * @typedef {Record<string, any>} TitleDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} TitlePlan - a describeRoP2*Draw result.
 * @typedef {Record<string, any>} TitleAssets - banks/sprites/spriteImages/font for the painters.
 * @typedef {Record<string, any>} TitleGeom - a frozen geometry table (ROP2_* consts / rop2*Geom results).
 * @typedef {{ lcdW?: number, lcdH?: number }} TitleLcdWords
 * @typedef {{ lcdW?: number, lcdH?: number, policy?: any }} TitleLcdPolicyWords
 */
/** _lcdG metrics (DM_Initialize 0x37de8) — the 240x400 REFERENCE instance.
 *  The ORIGINAL never bakes these: DM_Initialize writes them live from the
 *  surface (`strh r3,[r6,#0x4e]` H 0x37e58, `strh lr,[r6,#0x4a]` CY
 *  0x37e64, `strh ip,[r6,#0x4c]` W 0x37e68, `strh ip>>1,[r6,#0x48]` CX
 *  0x37e6c) and every popup painter re-reads them (`ldrsh r8,[r3,#0x48]`
 *  0x62ef4, `ldrsh r6,[r3,#0x48]` 0x6301c, …). Live surfaces resolve
 *  through `rop2TitleLcd(lcdW, lcdH)` — the describe* plans take the same
 *  words and derive CX=W>>1 / CY=H>>1 exactly like DM_Initialize (audit
 *  title-lcd-device-baked; the frozen consts stay the canonical model). */
export const ROP2_TITLE_LCD = Object.freeze({
  W: 240, H: 400, CX: 120, CY: 200, // 0x37e68 / 0x37e58 / 0x37e6c / 0x37e64
});

/** The LIVE `_lcdG` quad from the display words (never baked): DM_Initialize
 *  0x37e58-0x37e6c stores H/CY/W/CX with CX = W>>1 and CY = H>>1 (arithmetic
 *  >>1). Pass the canvas words; the reference instance is rop2TitleLcd(240,400). */
/**
 * @param {number} lcdW
 * @param {number} lcdH
 * @returns {TitleLcd}
 */
export function rop2TitleLcd(lcdW, lcdH) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH) || lcdW <= 0 || lcdH <= 0) {
    throw new RangeError(`rop2 title: live lcd words required, got ${String(lcdW)}x${String(lcdH)} (never bake the display)`);
  }
  return Object.freeze({ W: lcdW, H: lcdH, CX: lcdW >> 1, CY: lcdH >> 1 });
}

/**
 * @param {any} lcd
 * @param {number} [lcdW]
 * @param {number} [lcdH]
 * @returns {any}
 */
function resolveTitleLcd(lcd, lcdW, lcdH) {
  if (lcdW !== undefined || lcdH !== undefined) {
    return rop2TitleLcd(lcdW ?? ROP2_TITLE_LCD.W, lcdH ?? ROP2_TITLE_LCD.H);
  }
  if (lcd && (lcd.lcdW !== undefined || lcd.lcdH !== undefined)) {
    return rop2TitleLcd(lcd.lcdW ?? ROP2_TITLE_LCD.W, lcd.lcdH ?? ROP2_TITLE_LCD.H);
  }
  if (lcd && Number.isFinite(lcd.W) && Number.isFinite(lcd.CX) && Number.isFinite(lcd.CY)) {
    return lcd;
  }
  return ROP2_TITLE_LCD;
}

/** ';' popup-body line advance — the ORIGINAL draws the WHOLE body with ONE
 *  HF call (MenuFrame_drawPopupOnlyMsgY 0x62ebc `bl 0x55188` 0x62f40;
 *  MenuFrame_drawPopupMsg 0x62fd0 `bl 0x55f00` 0x6304c, whose
 *  HF_DrawTextAnchorH tail-calls the same 0x55188 drawer), and that drawer
 *  steps each row by HEIGHT_HAN+5 = 11+5 = 16 (`add r2,r2,#5` 0x55360;
 *  HEIGHT_HAN=11 from onStartApp `mov ip,#0xb` 0x2e6c8 → HF_Initialize
 *  strb 0x52e48). The port splits the ';' body into per-line ops, so its
 *  line step MUST be the same 16 (audit popup-multiline-pitch-15 — the old
 *  15 is RoP1's advance; line N sat (16-15)·(N-1) px too high). Moving a pin
 *  back to 15 means re-asserting RoP1's pitch against RoP2's HF drawer. */
export const ROP2_POPUP_LINE_PITCH = 16;

/** Resource bindings (Title_Initialize 0x38a98 literals 0x85f10/0x85f20/
 *  0x85f30; MenuFrame_LoadMenuRes 0x63b08 literals 0x863d0..0x86410). */
export const ROP2_TITLE_ART = Object.freeze({
  titleSprite: Object.freeze({ definition: 's/SPR_TITLE', container: 'i/IMG_TITLE' }), // 0x85f20 / 0x85f30
  mainSprite: Object.freeze({ definition: 's/SPR_MAIN', container: 'i/IMG_MAIN' }), // 0x863d0 / 0x863e0
  subTitleSprite: Object.freeze({ definition: 's/SPR_M_SUB', container: 'i/IMG_M_SUB' }), // 0x863f0 / 0x86400
  press: 'i/IMG_PRESS', // 0x85f10 — child 0 is 134x5
  grade: 'i/IMG_GRADE_12', // one child, 70x82 (GameInfo_Initialize 0x38134)
  mainMenuBank: 't/T_MAINM', // bank id 4 (MenuFrame_LoadMenuRes 0x63b64 mov r0,#4)
});

/** s/SPR_TITLE motion record (manifest index 759, 3927 B, exactEof; cells
 *  20/40/10/1 -> maxFrame 19/39/9/0). */
export const ROP2_TITLE_MOTIONS = Object.freeze({
  intro: 0, // 20 cells once -> changeSprMot(1) (0x38768)
  idle: 1, // 40 cells, loops forever; the 'touch the screen' state
  exit: 2, // 10 cells once -> SM_ReleaseBgSnd + LoadFrame_setLoadWhat(5) (0x389d8..0x389e0)
  staticBackdrop: 3, // 1 cell — MenuFrame_drawBack reuses THIS record (0x63a6c mov r2,#3)
  maxFrames: Object.freeze([19, 39, 9, 0]),
});

/** Frame cadence: menus/title run at 20 fps = 50 ms
 *  (MyTimer_setFrameRateMenu 0x68b4c `mov r0,#0x14`). The title sprite cell
 *  and _iTitleFrm advance ONLY on even MainFrame ticks (Title_Render
 *  0x38718 `tst r3,#1` + 0x3871c bne-skip; counter MainFrame_Process
 *  0x5bfb0) — ≈10 fps. frm wraps when (s8)frm > 0x15 (0x38784 `cmp r2,#0x15`
 *  / 0x38788 `movgt r2,#0`). The percent-alpha _iTitleFrm feeds to
 *  DM_change255Alpha is DISCARDED in this build (return clobbered 0x38800)
 *  — implement the ramp as a no-op, do NOT fade. */
export const ROP2_TITLE_TICK = Object.freeze({
  periodMs: 50,
  advanceGate: 1, // advance when (tick & 1) === 0
  frmWrap: 0x15, // reset frm once (s8)frm > 21
});

/** Title overlays, drawn ONLY in mot idle=1 (cmp gate 0x38708). All text is
 *  HF_DrawTextAnchorH mode 1 = CENTRED (0x55f00 `cmp ip,#1` branch 0x55f78).
 *  x/y are the 240x400 REFERENCE instance of the live words: the prompt and
 *  PRESS sit `dyFromBottom` above H centred on CX (0x38820 `sub r2,r2,#0x44`,
 *  0x38874 `sub r3,r3,#0x34`), GRADE sits at (W, 0) anchor 0x21 (0x38968
 *  `ldrsh r1,[fp,#0x4c]`), the version line on CX with the literal y #0x50
 *  (0x38940 `mov r2,#0x50`). describeRoP2TitleDraw derives ops from the LIVE
 *  words via the same deltas — never re-types 120/332/348/240. */
export const ROP2_TITLE_OVERLAYS = Object.freeze({
  // ORIGINAL-BUG P2-S07-07: Title_Render @0x386fc discards DM_change255Alpha result, drawing prompt text and PRESS overlay opaque
  onlyMotion: 1,
  prompt: Object.freeze({ kind: 'text', text: 'touch the screen', color: '#ff0000', x: 120, y: 332, mode: 'center' }), // 0x38800 mov r0,#0xff0000 / 0x38820 sub r2,r2,#0x44 (400-68)
  press: Object.freeze({ kind: 'image', bank: 'PRESS', child: 0, x: 120, y: 348, anchor: 0x11, alpha: 0xff }), // 0x38874 sub r3,r3,#0x34 / 0x3888c mov r2,#0x11 / scale 0x64/0x64 / 0x388a8 #0xff
  version: Object.freeze({ kind: 'text', text: 'v.1.0.1', color: '#333333', x: 120, y: 80, mode: 'center' }), // 0x3890c =0x333333 / 0x38940 mov r2,#0x50
  grade: Object.freeze({ kind: 'image', bank: 'GRADE', child: 0, x: 240, y: 0, anchor: 0x21, alpha: 0xff }), // 0x38968 ldrsh r1,[fp,#0x4c] (x=W) / y=0 / 0x38980 mov r2,#0x21
  gradeBox: Object.freeze({ x: 170, y: 0, w: 70, h: 82 }), // manifest i/IMG_GRADE_12 = 70x82 at anchor 0x21
  /** Live-word deltas behind the reference instance above (cited per field). */
  deltas: Object.freeze({
    promptDyFromBottom: -0x44, // 0x38820 sub r2,r2,#0x44
    pressDyFromBottom: -0x34, // 0x38874 sub r3,r3,#0x34
    versionY: 0x50, // 0x38940 mov r2,#0x50 — literal, no lcd read
  }),
});

/* ------------------------------------------------------- boot splash --- */

/** The two frames the phone shows BEFORE the title (never skippable: both
 *  elements register MainFrame_NullKey for keys AND points —
 *  GameInfo_SetElementFunc 0x380bc, EAFrame_SetElementFunc 0x38188):
 *   1. GameInfo (content-rating notice): onStartApp 0x2e6f4 calls
 *      GameInfo_Initialize 0x38110 (counter = 0 0x38120; loads
 *      i/IMG_GRADE_12 / i/IMG_GAME_GRADE_00 / i/IMG_GAME_GRADE_01
 *      0x38138-0x38160) before the 20 fps timer starts. GameInfo_Render
 *      0x381fc: white clear (`mvn ip,#0xff000000` 0x3822c), then three
 *      GM_DrawEffect blits (flip byte 0x10, scale 100, alpha 0xff, mode 5,
 *      anchor 0x21 = right/top): W > 0xb0 (0x3823c) -> (W-0x92, 2),
 *      (W-0x4a, 2), (W-2, 2) 0x382a8/0x38308/0x38368; else (W-0x4a, 2),
 *      (W-2, 2), (W-2, 0x56) 0x383f4/0x38454/0x384b4. After the frame
 *      whose counter passes 0x46 (0x38380 / 0x384cc `cmp r3,#0x46`) it
 *      tails GameInfo_Finalize 0x380a0 -> LoadFrame_setLoadWhat(1): 71
 *      drawn frames (counter 1..71; MainFrame_Process ++ precedes Render).
 *   2. EAFrame (publisher logo): LoadFrame lw1 -> EAFrame_Initialize
 *      0x38a70 (i/IMG_LOGO) + Finalize -> EAFrame_SetElementFunc (counter
 *      = 0 0x381c4). EAFrame_Render 0x38cc8: white clear, IMG_LOGO child 4
 *      at (CX, CY - (h*3)>>2) anchor 0x11 (Gbm_DrawGbmImg 0x38d74); the
 *      frame drawn at counter > 0x28 (0x38d7c) tails EAFrame_Finalize ->
 *      setLoadWhat(2) (the certification result is ignored: `b` 0x38c90).
 *      42 drawn frames (counter 0..41), then Title_Render's first frame. */
export const ROP2_BOOT_SPLASH = Object.freeze({
  gameInfoFrames: 0x46 + 1, // counter 1..71
  logoFrames: 0x28 + 2, // counter 0..41
  clear: '#ffffff',
  grades: Object.freeze([
    Object.freeze({ bank: 'GRADE', record: 'i/IMG_GRADE_12' }),
    Object.freeze({ bank: 'GRADE00', record: 'i/IMG_GAME_GRADE_00' }),
    Object.freeze({ bank: 'GRADE01', record: 'i/IMG_GAME_GRADE_01' }),
  ]),
  wideMinW: 0xb0 + 1, // `cmp r1,#0xb0; ble narrow` @0x3823c
  wide: Object.freeze([[-0x92, 2], [-0x4a, 2], [-2, 2]]), // dx from W, y
  narrow: Object.freeze([[-0x4a, 2], [-2, 2], [-2, 0x56]]),
  gradeAnchor: 0x21,
  logo: Object.freeze({ bank: 'LOGO', record: 'i/IMG_LOGO', child: 4, anchor: 0x11 }),
});

/** One boot-splash frame. `phase` 'gameinfo' | 'logo'; `logoH` = the decoded
 *  IMG_LOGO child-4 height (Gbm_getHeight 0x38d38; 78 in the shipped
 *  corpus). Geometry derives from the LIVE display words. */
/**
 * @param {{ phase?: string, lcdW?: number, lcdH?: number, logoH?: number }} opts
 * @returns {any}
 */
export function describeRoP2BootSplashDraw(opts = {}) {
  const { phase = 'gameinfo', lcdW, lcdH, logoH = 78 } = opts;
  const lcd = lcdW === undefined && lcdH === undefined ? ROP2_TITLE_LCD : rop2TitleLcd(lcdW ?? ROP2_TITLE_LCD.W, lcdH ?? ROP2_TITLE_LCD.H);
  const s = ROP2_BOOT_SPLASH;
  /** @type {any[]} */ const draws = [{ kind: 'clear', x: 0, y: 0, w: lcd.W, h: lcd.H, color: s.clear }];
  if (phase === 'gameinfo') {
    const layout = lcd.W >= s.wideMinW ? s.wide : s.narrow;
    s.grades.forEach((g, i) => {
      draws.push({ kind: 'image', bank: g.bank, child: 0, x: lcd.W + layout[i][0], y: layout[i][1], anchor: s.gradeAnchor, alpha: 0xff });
    });
  } else if (phase === 'logo') {
    requirePlan(Number.isInteger(logoH) && logoH >= 0, `logo height ${logoH}`);
    const drop = (((logoH & 0xffff) * 3) >> 2); // smulbb *3, asr #2 (positive: no rounding bias)
    draws.push({ kind: 'image', bank: s.logo.bank, child: s.logo.child, x: lcd.CX, y: lcd.CY - drop, anchor: s.logo.anchor, alpha: 0xff });
  } else {
    requirePlan(false, `bad splash phase ${phase}`);
  }
  return { kind: 'rop2-boot-splash', phase, draws };
}

/* ------------------------------------------------------------- main menu */

/** Frozen .data tables (file offsets 0x8c49c / 0x8c4a4 / 0x8c4b0). */
export const ROP2_MAIN_MENU_ORDER = Object.freeze([0, 1, 2, 3, 9, 4]);
export const ROP2_MAIN_MENU_X = Object.freeze([1, -15, 1, 2, -18, -2]);
export const ROP2_MAIN_MENU_Y = Object.freeze([-57, -36, -16, 4, 25, 46]);

/** Row -> target ids, indexed by ROW index (MenuFrame_selectMainMenu 0x6389c
 *  jump table 0x638bc..0x638d0). The host acts on these. */
export const ROP2_MAIN_MENU_TARGETS = Object.freeze(['start', 'options', 'help', 'network', 'cash-shop', 'quit']);

/** Per-row origin (s/SPR_MAIN flags 0x12) + inclusive 54x14 hit zone. */
export const ROP2_MAIN_MENU_ROWS = Object.freeze(
  ROP2_MAIN_MENU_X.map((dx, i) => Object.freeze({
    row: i,
    artGroup: ROP2_MAIN_MENU_ORDER[i],
    origin: Object.freeze({ x: 120 + dx, y: 200 + ROP2_MAIN_MENU_Y[i] }), // (121,143)(105,164)(121,184)(122,204)(102,225)(118,246)
    zone: Object.freeze({ x: 120 + dx - 27, y: 200 + ROP2_MAIN_MENU_Y[i] - 7, w: 54, h: 14 }), // 0x632a8 sub #0x1b / 0x632ac sub #7 / 0x632b8 #0x36 / 0x632cc #0xe
    target: ROP2_MAIN_MENU_TARGETS[i],
  })),
);

/** s/SPR_MAIN motion bases (setMainSprMotion 0x610e8: action = base +
 *  ORDER[row]*4; the 40-action record confirms the 21/1/6/1 cell cycle). */
export const ROP2_MAIN_MENU_MOTION = Object.freeze({
  selectIn: 0, // 21 cells (action%4==0)
  selectedStatic: 1, // 1 cell
  pulse: 2, // 6 cells (action%4==2)
  unselectedStatic: 3, // 1 cell
  selectInCells: 21,
  pulseCells: 6,
  pulsePeriodFrames: 30, // MenuFrame_Process 0x611c0 cmp r1,#0x1e
  pulseSentinel: -1, // 0x611ac tst r1,#0x8000 — disabled while the select-in runs
  cellAdvance: 'drawn+1 every frame, UNGATED — unlike the title sprite (0x63ef0 add r0,r0,#1 / 0x63ef4 strb)',
    /**
     * @param {number} row
     * @param {number} base
     * @returns {number}
     */
  actionFor(row, base) {
    if (!Number.isInteger(row) || row < 0 || row >= 6) throw new RangeError(`rop2 title: menu row ${row}`);
    if (!Number.isInteger(base) || base < 0 || base > 3) throw new RangeError(`rop2 title: motion base ${base}`);
    return base + ROP2_MAIN_MENU_ORDER[row] * 4; // 0x61104 add r1,r1,r4,lsl #2
  },
});

/* ------------------------------------------------------- start / confirm */

/** StartMenu_Render 0x73f68 + StartMenu_checkTouchPoint 0x73e54 +
 *  selectStartMenu 0x75070. */
export const ROP2_START_MENU = Object.freeze({
  count: 4, // setMenu(_startMenu,4,1,4) 0x7511c-family
  y0: 142, // 0x73f9c sub r7,r7,#0x3a (CY-58)
  step: 28, // 0x74048 add r7,r7,#0x1c
  rowYs: Object.freeze([142, 170, 198, 226]),
  rect: Object.freeze({ centreX: 120, wSelected: 144, wUnselected: 132, h: 16, anchor: 0x11 }), // 0x73fc4 movne #0x84 / moveq #0x90; h 0x10 @0x73fcc
  text: Object.freeze({ x: 120, dy: 3, colorSelected: '#ffffff', colorUnselected: '#6e6e6e', mode: 'center' }), // 0x74030 add r2,r6,#3
  zoneXSelected: 48, // 0x73ee0 moveq r3,#0x48 -> x = 120-0x48
  zoneXUnselected: 54, // 0x73ee4 movne r3,#0x42 -> x = 120-0x42
  labelsBank: 't/T_MAINM',
  labelIds: Object.freeze([0, 1, 2, 3]), // 처음부터 / 불러오기 / 다시하기 / 컬렉션 리스트
  targets: Object.freeze(['new-game', 'continue', 'restart', 'collection']), // 0x75070 jump table 0->NewGame 1->Continue 2->Restart 3->Collection
  defaultCursorWithSave: 1, // 0x75194 branch: setSelMenu(..., curSel=1) when a save exists
  returnKeyRow: -0x10, // CLR/back (StartMenu_KeyPressed 0x750b0 -> MenuFrame_OnMsgOpen(0))
  /** StartMenu_checkTouchPoint 0x73e54 scans SIX row zones, not four: the
   *  loop exit is `cmp r6,#0x6000000` (r6 = row<<24) 0x73ebc/0x73f40 with
   *  y += 0x1c per row 0x73ec4. Rows 4/5 (y 254/282) have no label: a tap
   *  there feeds MenuFrame_SelectTouchMenuList(_startMenu, 4|5) 0x73f3c, so
   *  the cursor lands on a phantom row (no rect highlighted) and a second tap
   *  posts -5 -> StartMenu_selectStartMenu 0x75070 default arm (`bx lr`). */
  touchRows: 6,
});

/** MenuFrame_drawMenuSelRect 0x62e60 -> drawSelRectColor 0x62d48: body
 *  colourA (x+3,y,w-6,h) + edge bands colourB [(x,y+1,1,h-2),(x+1,y,2,h),
 *  (x+w-3,y,2,h),(x+w-1,y+1,1,h-2)], alpha PERCENT 0x64 (0x62e94;
 *  DM_FillRectAlphaRGB 0x33d14 takes percent). */
export const ROP2_SEL_RECT_COLORS = Object.freeze({
  selected: Object.freeze({ body: '#444738', edges: '#e1bd76' }), // 0x62e6c =0x444738 / 0x62e70 =0xe1bd76
  unselected: Object.freeze({ body: '#1e2217', edges: '#505342' }), // 0x62e78 =0x1e2217 / 0x62e80 =0x505342
  alphaPct: 0x64,
});

/** NewGame_Render 0x75650 layer order: drawBack -> drawSubMenuTitle ->
 *  save-info round frame + 2 lines -> popup band + _popMsg lines -> yes/no
 *  sel-rects + labels -> drawCancel (title.md step 13). Geometry derives from
 *  the LCD words (never re-typed 120/200).
 *
 *  The (80,190,80,19)-family ONE-LINE rect this const used to carry is the
 *  _popMsg STASH from MenuFrame_setFramePopupList 0x613ac (h=15*lines+4,
 *  centred) — consumed only by the drawPopupMsg 0x63004 path, never by
 *  NewGame_Render, which draws its own band + info frame with direct args. */
export const ROP2_CONFIRM_POPUP = Object.freeze({
  /** save-info round frame (38,137,164,44): 0x7566c (x=CX-0x52, y=CY-0x3f,
   *  w=0xa4, h=0x2c; drawRoundLineRect 0x627bc: edges 0x374430 + inset fill
   *  0x7d846a, both alpha percent 0x32). */
  info: Object.freeze({ x: ROP2_TITLE_LCD.CX - 0x52, y: ROP2_TITLE_LCD.CY - 0x3f, w: 0xa4, h: 0x2c }),
  /** info lines (floor/room, hero/time): y0=CY-0x35=147 0x7575c,
   *  y1=CY+HEIGHT_HAN-0x32=161 0x75830 (HEIGHT_HAN=11 0xa18ec, GOT slot
   *  0x8c438); colour 0xFDFF9A (0xfe0000-0x66 0x756d4). The VALUES come from
   *  the loaded save (unavailable pre-game in the port) — the plan takes
   *  caller infoLines and notes 'save-info-unavailable' when null. */
  infoLines: Object.freeze({ x: ROP2_TITLE_LCD.CX, y0: ROP2_TITLE_LCD.CY - 0x35, y1: ROP2_TITLE_LCD.CY + 11 - 0x32, color: '#fdff9a', mode: 'center' }),
  /** question band (0,201,240,53): drawPopupFrame_XYWH 0x75840 (0, CY+1, W,
   *  0x35, style 1, alpha 0x50). */
  band: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY + 1, w: ROP2_TITLE_LCD.W, h: 0x35, style: 1, alphaPct: 0x50 }),
  /** popup message: drawPopupOnlyMsgY 0x75864, colour literal 0xb2c899
   *  0x75ac4, y=CY+0xe=214 0x7588c; the ';' body is ONE HF call whose row
   *  advance is HEIGHT_HAN+5 = 16 (drawPopupMsg step 0x6304c -> 0x55360;
   *  the setFramePopupList 15xlines STASH height 0x613d4 is the frame rect,
   *  not the drawn step — ROP2_POPUP_LINE_PITCH). */
  msg: Object.freeze({ x: ROP2_TITLE_LCD.CX, y: ROP2_TITLE_LCD.CY + 0x0e, color: '#b2c899', mode: 'center', lineHeight: ROP2_POPUP_LINE_PITCH }),
  /** delete-notice single line: y=CY+0x1b-(HEIGHT_HAN>>1)=222 0x7587c. */
  noticeMsgY: ROP2_TITLE_LCD.CY + 0x1b - (11 >> 1),
  rows: Object.freeze({
    y: 275, h: 16, w: 66, // 0x73d1c add r3,r3,#0x4b / 0x73d90 mov ip,#0x10 / 0x73d48 mov fp,#0x42
    entry0x: 45, entry1x: 129, // 0x73d7c subne r2,r2,#0x4b / 0x73d78 addeq r2,r2,#9
    deleteNotice: Object.freeze({ x: 87, y: 275, w: 66, h: 16 }), // 0x73df8 sub r2,r2,#0x21
  }),
  /** row labels: centres CX∓0x2a = 78/162 0x75950, y=CY+0x4e=278 0x75984;
   *  Text_getText(0,0)/(0,1) 0x7596c/0x759bc; selected #ffffff vs unselected
   *  0x4c4c4c (literal 0x75acc) 0x7595c. */
  rowLabels: Object.freeze({
    bank: 0, ids: Object.freeze([0, 1]), x0: ROP2_TITLE_LCD.CX - 0x2a, x1: ROP2_TITLE_LCD.CX + 0x2a,
    y: ROP2_TITLE_LCD.CY + 0x4e, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center',
  }),
  /** delete-notice label: Text_getText(0,16)='OK' 0x75a50, centred (120,278). */
  noticeLabel: Object.freeze({ bank: 0, id: 16, x: ROP2_TITLE_LCD.CX, y: ROP2_TITLE_LCD.CY + 0x4e, color: '#ffffff', mode: 'center' }),
  defaultCursor: Object.freeze({ newGame: 1, continue: 0, restart: 1 }), // 0x74e3c (Restart forces _newGameMenu[0]=1)
  bodyIds: Object.freeze({ newGame: 4, continue: 5, restart: 6 }), // t/T_MAINM
  deleteNoticeId: 9, // '삭제되었습니다.'
  bodyWidth: 80, // setPopupMsg width arg 0x50 (0x74ff8 mov r2,#0x50)
});

/**
 * @param {boolean} cond
 * @param {string} msg
 * @returns {void}
 */
function requirePlan(cond, msg) {
  if (!cond) throw new Error(`rop2 title plan: ${msg}`);
}

export { resolveTitleLcd, requirePlan };
