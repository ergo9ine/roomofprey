// @ts-check
/** RoP2 (game pack 2) NATIVE TITLE + MAIN MENU draw-plan — pure geometry +
 *  ordered draw ops; no DOM, no state ownership, no host wiring. The RoP2
 *  analogue of src/render/native-title-menu.js (same plan-as-pure-data shape,
 *  RoP2's own numbers). Every value is cited to
 *  assets/guest/libroomofprey2.arm32 (symbols .analysis/rop2/native/
 *  guest-symbols2.json; spec .analysis/rop2/spec-port/title.md).
 *
 * Native sources:
 *  - `DM_Initialize 0x37de8`: _lcdG W=240 (+0x4c 0x37e68), H=400 (+0x4e
 *    0x37e58), CX=120 (+0x48 0x37e6c), CY=200 (+0x4a 0x37e64).
 *  - `Title_Render 0x3863c`: black clear -> s/SPR_TITLE motion (0x386c4
 *    `mov ip,#0x12`) -> (idle mot only) 'touch the screen' (0x38820
 *    y=H-0x44) / i/IMG_PRESS child 0 (0x38874 y=H-0x34 anchor 0x11) /
 *    'v.1.0.1' (0x38940 y=0x50) / i/IMG_GRADE_12 at (W,0) anchor 0x21
 *    (0x38968/0x38980).
 *  - `MenuFrame_Render 0x63e24` + `.data` tables _iMainMenuOrder 0x8d49c
 *    (00 01 02 03 09 04), _iMainMenuX 0x8d4a4 {1,-15,1,2,-18,-2},
 *    _iMainMenuY 0x8d4b0 {-57,-36,-16,4,25,46}; six s/SPR_MAIN rows at
 *    (CX+X[i], CY+Y[i]) flags 0x12, cell = drawn+1 every frame (0x63ef0).
 *  - `MenuFrame_checkTouchPoint 0x63244`: zone = (CX+X-0x1b, CY+Y-7, 0x36,
 *    0xe) with `MainFrame_isPointInZone 0x5ba4c` INCLUSIVE semantics; first
 *    hit only, two-tap rule at 0x632f8.
 *  - `MenuFrame_selectMainMenu 0x6389c`: row -> target jump table
 *    (start/options/help/network/cash-shop/quit).
 *  - `MenuFrame_setMainSprMotion 0x610e8`: action = base + ORDER[row]*4.
 *  - `MenuFrame_Process 0x61198`: idle pulse every 30 frames (0x611c0
 *    cmp r1,#0x1e), sentinel -1 while animating.
 *  - `StartMenu_Render 0x73f68` (rows y 142 step 28, rect 0x90/0x84 x 0x10
 *    anchor 0x11, label y+3 centred) / `StartMenu_checkTouchPoint 0x73e54`
 *    (zone x 48 sel / 54 unsel) / `StartMenu_selectStartMenu 0x75070`.
 *  - `MenuFrame_drawMenuSelRect 0x62e60` -> `MenuFrame_drawSelRectColor
 *    0x62d48` (body colourA + 4 edge bands colourB, alpha 0x64 percent).
 *  - `NewGame_checkTouchPoint 0x73ce8`: confirm rows y=CY+0x4b=275,
 *    w 0x42=66, h 0x10; x = CX-0x4b=45 / CX+9=129; notice OK CX-0x21=87.
 *  - `MenuFrame_setPopupMsg 0x61424` -> `MenuFrame_setFramePopupList
 *    0x613ac` (h=15*1+4=19, w=80, x=(W-w)>>1, y=(H-h)>>1) ->
 *    `MenuFrame_drawPopupFrame 0x62784` (style 1, alpha 0x50) and the black
 *    body `HF_DrawTextAnchorH 0x55f00` mode 1 at (CX, frameY+4), strWidth
 *    1000 -> no soft wrap, ';' = line break only.
 *  - `GameMenu_drawSubMenuTitle 0x46e28`: s/SPR_M_SUB at (120, CY-0x4e=122)
 *    flags 0x11 (0x46e4c/0x46ea0), cell = drawn+1 every frame (0x46eac).
 */
import {
  applyAnchor } from '../../../../platform/primitives/anchors.js';
import { drawSpriteCell,
  getMaxFrame,
  resolveDrawnCell } from './sprite.js';
import { paintWidePartOp } from './effects.js';
import { layoutRoP2Text,
  rop2HfGetWidth,
  ROPE2_COLOR } from './text.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';
import { assertAlphaPct,
  alphaFraction,
} from '../../../../platform/primitives/alpha-domains.js';
import {
  dmFillRectRGB, dmFillRectAlphaRGB, rop2MenuFramePopupXYWH, rop2MenuFrameRoundLineRect,
  rop2MenuFrameSelRectColor, rop2MenuFrameItemDscBox, rop2MenuFrameScrollBar,
} from './prim565.js';
import { blitRop2Image, blitRop2SpritePart } from './rop2-draw.js';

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

/** The confirm geometry RE-DERIVED from the LIVE _lcdG quad (every derived
 *  field above is the same CX/CY/W delta the native painter reads — e.g.
 *  drawPopupFrame_XYWH(0, CY+1, W, 0x35) 0x75840, msg y=CY+0x0e 0x7588c,
 *  rows CX-0x4b/CX+9 0x73d7c/0x73d78). At the reference instance the result
 *  is numerically the frozen ROP2_CONFIRM_POPUP (pinned by
 *  tests/rop2-audit-F2-render.test.js). */
/**
 * @param {TitleLcd} lcd
 * @returns {any}
 */
export function rop2ConfirmPopupGeom(lcd = ROP2_TITLE_LCD) {
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_CONFIRM_POPUP,
    info: Object.freeze({ x: CX - 0x52, y: CY - 0x3f, w: 0xa4, h: 0x2c }),
    infoLines: Object.freeze({ x: CX, y0: CY - 0x35, y1: CY + 11 - 0x32, color: '#fdff9a', mode: 'center' }),
    band: Object.freeze({ x: 0, y: CY + 1, w: W, h: 0x35, style: 1, alphaPct: 0x50 }),
    msg: Object.freeze({ x: CX, y: CY + 0x0e, color: '#b2c899', mode: 'center', lineHeight: ROP2_POPUP_LINE_PITCH }),
    noticeMsgY: CY + 0x1b - (11 >> 1),
    rows: Object.freeze({
      y: CY + 0x4b, h: 0x10, w: 0x42,
      entry0x: CX - 0x4b, entry1x: CX + 9,
      deleteNotice: Object.freeze({ x: CX - 0x21, y: CY + 0x4b, w: 0x42, h: 0x10 }),
    }),
    rowLabels: Object.freeze({
      bank: 0, ids: Object.freeze([0, 1]), x0: CX - 0x2a, x1: CX + 0x2a,
      y: CY + 0x4e, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center',
    }),
    noticeLabel: Object.freeze({ bank: 0, id: 16, x: CX, y: CY + 0x4e, color: '#ffffff', mode: 'center' }),
  });
}

/** NewGame_Render's save-info lines (0x756c0-0x75838), printed from the
 *  globals GameData_LoadForMainMenu 0x40df4 loaded from "at":
 *   line 0 = sprintf("%s %s", sprintf("%d%s", MiniMap_getFloor(
 *     _iMiniMapIdx) + 1, T_MAINM[8]), ItemData_getRoomTitle(_iMapTitleIdx)+1)
 *     (0x75718 / 0x75750 — the +1 skips the CSV length byte of d/DI_7
 *     column 2, i.e. the plain room title);
 *   line 1 = sprintf("%s %s", T_MAINM[10 + _iCurTeamIdx] (0x757a4),
 *     StartMenu_TimeToChar(_lPlayTime / 1000) (0x757c8-0x757d8)).
 *  MiniMap_getFloor 0x459cc: the first k with _iMapIdx[k] >= idx (the five
 *  s8 bounds at .data 0x8d474 = 6,13,20,29,36), else 5.
 *  StartMenu_TimeToChar 0x73a80: "%d%d:%d%d:%d%d" of h/10, h%10, m/10,
 *  m%10, s/10, s%10 (h = sec/3600, m = rest/60). */
export const ROP2_MINIMAP_FLOOR_BOUNDS = Object.freeze([6, 13, 20, 29, 36]);

/**
 * @param {any} miniMapIdx
 * @returns {number}
 */
export function rop2MiniMapFloor(miniMapIdx) {
  const idx = ((miniMapIdx & 0xff) << 24) >> 24; // ldrsb _iMiniMapIdx @0x756e4
  for (let k = 0; k < ROP2_MINIMAP_FLOOR_BOUNDS.length; k += 1) {
    if (ROP2_MINIMAP_FLOOR_BOUNDS[k] >= idx) return k; // cmp / movge @0x459e0..0x45a24
  }
  return 5; // movlt r0,#5 @0x45a28
}

/**
 * @param {any} seconds
 * @returns {string}
 */
export function rop2TimeToChar(seconds) {
  const sec = Math.trunc(Number(seconds) || 0) | 0;
  const h = Math.trunc(sec / 3600); // smull 0x91a2b3c5, asr #11 @0x73a90-0x73a9c
  const rest = sec - h * 3600;
  const m = Math.trunc(rest / 60); // smull 0x88888889, asr #5 @0x73abc-0x73ac8
  const s = rest - m * 60;
  /** @type {(v: number) => string} */ const d = (v) => `${Math.trunc(v / 10)}${v % 10}`; // /10 via 0x66666667 @0x73af4-0x73b30
  return `${d(h)}:${d(m)}:${d(s)}`; // '%d%d:%d%d:%d%d' @0x86688
}

/**
 * @param {string} str
 * @returns {string}
 */
function rop2TruncatePreviewLine(str) {
  let totalBytes = 0;
  for (const ch of str) {
    totalBytes += (ch.codePointAt(0) ?? 0) > 0x7f ? 2 : 1;
  }
  if (totalBytes <= 1) return '';
  const limit = totalBytes - 1;
  let off = 0;
  let out = '';
  for (const ch of str) {
    if (off >= limit) break;
    out += ch;
    off += (ch.codePointAt(0) ?? 0) > 0x7f ? 2 : 1;
  }
  return out;
}

/** The two info lines from a decoded "at" record (saves.js codec lanes
 *  miniMapIdx / mapTitleIdx / teamIdx / playTimeMs) and the content banks.
 *  Returns null when there is no record; a missing bank entry leaves that
 *  part empty (never invented). */
/**
 * @param {any} run
 * @param {any} content
 * @param {{ policy?: any }} opts
 * @returns {(string[]|null)}
 */
export function rop2ConfirmInfoLines(run, content, opts = {}) {
  const { policy = null } = opts;
  if (!run || typeof run !== 'object') return null;
  const mainm = content?.textBanks?.['t/T_MAINM']?.entries ?? {};
  const titles = content?.roomTitleByMap ?? null;
  const titleIdx = ((Number(run.mapTitleIdx) & 0xff) << 24) >> 24; // ldrsb @0x75728
  const room = titles && typeof titles.get === 'function' ? titles.get(titleIdx) : null;
  const floorWord = String(mainm[8] ?? '');
  const team = String(mainm[10 + (((Number(run.teamIdx) & 0xff) << 24) >> 24)] ?? '');
  const time = rop2TimeToChar(Math.trunc((Number(run.playTimeMs) || 0) / 1000)); // __aeabi_ldivmod by 1000 @0x757c8
  const rawLine0 = `${rop2MiniMapFloor(run.miniMapIdx) + 1}${floorWord} ${String(room?.name ?? '')}`;
  // ORIGINAL-BUG P2-S07-08: NewGame_Render @0x75774 subtracts 1 from Text_getTextSize of line 0, truncating a trailing ASCII character
  // ORIGINAL-BUG P2-S09-06: the same 0x7576c-0x7578c byte budget drops the last ASCII room-title digit
  const line0 = applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B20', 'NewGame_Render:full-room-title-len', { rawLine0 })
    ? rawLine0
    : rop2TruncatePreviewLine(rawLine0);
  return [
    line0,
    `${team} ${time}`,
  ];
}

/** Sub-title heading strip (step 14), drawn by the sub-menu Renders that call
 *  drawSubMenuTitle 0x46e28 (start/confirm/help/net-0-1-60; quit's byte is -1
 *  and cash state-35 never calls it): 11 actions x 16 cells, cell = drawn+1
 *  every frame (0x46eac, host-owned counter, overruns draw cell 0). */
export const ROP2_SUBTITLE = Object.freeze({
  origin: Object.freeze({ x: 120, y: 122 }), // 0x46e4c sub ip,ip,#0x4e
  flags: 0x11, // 0x46ea0 mov ip,#0x11 — centre-X / top-Y
  actions: 11, // s/SPR_M_SUB (manifest 758, 7329 B): 11 actions x 16 cells each
  cells: 16,
  labels: Object.freeze(['start-menu', 'options', 'help', 'network', 'new-game', 'continue', 'collection', 'characters', 'keywords', 'endings', 'cash-shop']),
});

/** ONE `_cSprMSubTitle+0x40` frame byte per process (GameMenu_drawSubMenuTitle
 *  0x46e88 draws the stored cell and 0x46eac stores returned+1). Every
 *  title-chain owner that calls drawSubMenuTitle — the title/start/confirm/
 *  help/network/cash frames, the host OptMenu overlay and the Collection hub
 *  — must advance THIS byte, so Settings renders move the phase the shop then
 *  draws (S23-20). Hosts pass the object through `ctx.subTitlePhase`; a
 *  headless adapter with no ctx gets a private one. */
export const ROP2_SUBTITLE_PHASE = { cell: 0 };

/** MenuFrame_drawPopupFrame_XYWH 0x62520 style-1 branch 0x62618: seven
 *  full-width bands #898989/#575757/#292929/#000000(h-6)/#292929/#575757/
 *  #898989 (literals 0x62778/0x6277c/0x62780). Shared by the confirm popup
 *  and the acquisition popups. */
export const ROP2_POPUP_BANDS = Object.freeze(['#898989', '#575757', '#292929', '#000000', '#292929', '#575757', '#898989']);

/* ---------------------------------------------------------------- helpers */

/** Inclusive MainFrame_isPointInZone 0x5ba4c test (both far edges included). */
/**
 * @param {number} x
 * @param {number} y
 * @param {{ x: number, y: number, w: number, h: number }} zone
 * @returns {boolean}
 */
export function pointInZoneRoP2(x, y, zone) {
  return x >= zone.x && x <= zone.x + zone.w && y >= zone.y && y <= zone.y + zone.h;
}

/**
 * @param {TitleLcd} lcd
 * @returns {any}
 */
export function rop2StartMenuGeom(lcd = ROP2_TITLE_LCD) {
  if (lcd === ROP2_TITLE_LCD) return ROP2_START_MENU;
  const { CX, CY } = lcd;
  const y0 = CY - 0x3a;
  return Object.freeze({
    ...ROP2_START_MENU,
    y0,
    rowYs: Object.freeze([0, 1, 2, 3].map((i) => y0 + ROP2_START_MENU.step * i)),
    rect: Object.freeze({ ...ROP2_START_MENU.rect, centreX: CX }),
    text: Object.freeze({ ...ROP2_START_MENU.text, x: CX }),
    zoneXSelected: CX - 0x48,
    zoneXUnselected: CX - 0x42,
  });
}

/** Main-menu hit test (native scans 0..5, first hit wins — 0x63268 loop). */
/**
 * @param {number} x
 * @param {number} y
 * @param {TitleLcdWords} opts
 * @returns {number}
 */
export function titleRowAt(x, y, opts = {}) {
  const { lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  for (let i = 0; i < ROP2_MAIN_MENU_ROWS.length; i += 1) {
    const zone = lcd === ROP2_TITLE_LCD
      ? ROP2_MAIN_MENU_ROWS[i].zone
      : { x: lcd.CX + ROP2_MAIN_MENU_X[i] - 27, y: lcd.CY + ROP2_MAIN_MENU_Y[i] - 7, w: 54, h: 14 };
    if (pointInZoneRoP2(x, y, zone)) return i;
  }
  return -1;
}

/** Start-menu hit test with the selection-dependent zone geometry. Scans the
 *  native SIX zones (ROP2_START_MENU.touchRows, 0x73ebc) — rows 4/5 are the
 *  phantom zones below the four labels; the caller decides what a phantom
 *  cursor does (selectStartMenu's default arm: nothing). */
// ORIGINAL-BUG P2-S07-03: StartMenu_checkTouchPoint @0x73e54 scans 6 touch rows, accepting invisible rows 4 and 5
/**
 * @param {number} x
 * @param {number} y
 * @param {number} selectedRow
 * @param {TitleLcdPolicyWords} opts
 * @returns {number}
 */
export function startMenuRowAt(x, y, selectedRow, opts = {}) {
  const { lcdW, lcdH, policy } = opts;
  const g = rop2StartMenuGeom(resolveTitleLcd(null, lcdW, lcdH));
  for (let i = 0; i < g.touchRows; i += 1) {
    const sel = i === selectedRow;
    const hit = pointInZoneRoP2(x, y, {
      x: sel ? g.zoneXSelected : g.zoneXUnselected,
      y: g.y0 + g.step * i, // CY-0x3a + 0x1c*i (@0x73e9c / @0x73ec4)
      w: sel ? g.rect.wSelected : g.rect.wUnselected,
      h: g.rect.h,
    });
    if (!hit) continue;
    if (i >= g.count && applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B20', 'StartMenu_checkTouchPoint:ignore-phantom-rows', { row: i })) {
      return -1;
    }
    return i;
  }
  return -1;
}

/** Confirm-popup hit test; the delete notice replaces both rows with one OK
 *  zone and swallows all other input (NewGame_KeyPressed 0x754a8 gate). */
/**
 * @param {number} x
 * @param {number} y
 * @param {{ deleteNotice?: boolean, lcdW?: number, lcdH?: number }} opts
 * @returns {(string|number)}
 */
export function confirmRowAt(x, y, opts = {}) {
  const { deleteNotice = false, lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const rows = lcd === ROP2_TITLE_LCD ? ROP2_CONFIRM_POPUP.rows : rop2ConfirmPopupGeom(lcd).rows;
  if (deleteNotice) return pointInZoneRoP2(x, y, rows.deleteNotice) ? 'delete-ok' : -1;
  if (pointInZoneRoP2(x, y, { x: rows.entry0x, y: rows.y, w: rows.w, h: rows.h })) return 0;
  if (pointInZoneRoP2(x, y, { x: rows.entry1x, y: rows.y, w: rows.w, h: rows.h })) return 1;
  return -1;
}

/** Native two-tap rule for every menu list (0x632f8-0x63328 and
 *  MenuFrame_SelectTouchMenuList): a tap on a NON-selected row only moves
 *  the cursor; a tap on the ALREADY-selected row activates. */
/**
 * @param {number} row
 * @param {number} currentSel
 * @returns {string}
 */
export function roP2TapOutcome(row, currentSel) {
  if (row < 0) return 'none';
  return row === currentSel ? 'activate' : 'move';
}

/** Title_changeSprMot 0x38040: mot=m, frm=0, cell=0 (sole writers besides
 *  the Render ++). */
/**
 * @param {any} state
 * @param {number} mot
 * @returns {any}
 */
export function changeRoP2TitleMot(state, mot) {
  if (!Number.isInteger(mot) || mot < 0 || mot > 3) throw new RangeError(`rop2 title: bad motion ${mot}`);
  return { mot, frm: 0, cell: 0 };
}

/** Title_KeyPressed 0x385e4 verbatim — ignores the key code: idle -> exit,
 *  intro -> skip to idle, exit/anything -> main menu NOW. */
/**
 * @param {any} state
 * @returns {any}
 */
export function roP2TitleTap(state) {
  if (state.mot === ROP2_TITLE_MOTIONS.idle) return { state: changeRoP2TitleMot(state, ROP2_TITLE_MOTIONS.exit), event: null };
  if (state.mot === ROP2_TITLE_MOTIONS.intro) return { state: changeRoP2TitleMot(state, ROP2_TITLE_MOTIONS.idle), event: null };
  return { state, event: 'to-menu' };
}

/** Pure per-tick title step (Title_Render 0x38718-0x38788 + MainFrame_Process
 *  0x5bfa4 tick++). `tick` is the MainFrame counter. Mirrors the draw ->
 *  store-returned-cell -> ++ cycle: an idle(1) overrun cell clamps to 0 so
 *  mot 1 loops 0..39 forever (0x38764 SP_drawSprite return 0 + 0x38730 ++),
 *  an intro(0) overrun calls changeSprMot(1) (cell/frm reset), an exit(2)
 *  overrun raises 'to-menu' EXACTLY ONCE (native LoadFrame_setLoadWhat(5)
 *  swaps the frame; the loop must not keep stepping a dead title).
 *  Returns {state, event:null|'to-menu'}. */
/**
 * @param {any} state
 * @param {number} tick
 * @returns {any}
 */
export function stepRoP2Title(state, tick) {
  if (state.exitDone) return { state, event: null }; // handoff consumed — a dead title never re-steps
  let { mot, frm = 0, cell } = state;
  let event = null;
  if ((tick & ROP2_TITLE_TICK.advanceGate) === 0) {
    cell += 1; // 0x38730 _cSprTitle[0x40]++
    frm += 1;
    const s8cell = ((cell & 0xff) << 24) >> 24; // u8 store + s8 compare (0x38754-0x38764)
    if (s8cell > ROP2_TITLE_MOTIONS.maxFrames[mot]) {
      if (mot === ROP2_TITLE_MOTIONS.intro) ({ mot, frm, cell } = changeRoP2TitleMot({ mot, frm, cell }, ROP2_TITLE_MOTIONS.idle));
      else if (mot === ROP2_TITLE_MOTIONS.exit) { event = 'to-menu'; return { state: { mot, frm, cell, exitDone: true }, event }; } // LoadFrame_setLoadWhat(5) swaps the frame — once
      else cell = 0; // idle loops: SP_drawSprite clamped the draw to cell 0
    }
    if (((frm & 0xff) << 24 >> 24) > ROP2_TITLE_TICK.frmWrap) frm = 0; // 0x38784 cmp #0x15 / 0x38788 movgt 0
  }
  return { state: { mot, frm, cell }, event };
}

/* ------------------------------------------------------------- draw plans */

/**
 * @param {boolean} cond
 * @param {string} msg
 * @returns {void}
 */
function requirePlan(cond, msg) {
  if (!cond) throw new Error(`rop2 title plan: ${msg}`);
}

/** Title frame ops for one rendered frame — EXACTLY the Title_Render 0x3863c
 *  order. BGM latch (0x38684) is a host effect, never a draw op. `{lcdW,lcdH}`
 *  threads the LIVE display words (native reads _lcdG for the clear, the
 *  (CX,CY) sprite origin and every overlay — audit title-lcd-device-baked);
 *  omitted, the plan is the 240x400 reference instance, byte-identical to the
 *  frozen ROP2_TITLE_OVERLAYS ops. */
/**
 * @param {number} frm
 * @returns {number}
 */
function titleIdleFadeAlpha255(frm) {
  const f = Math.max(0, Math.min(21, frm | 0));
  const pct = Math.min(100, 40 + Math.min(f, 21 - f) * 10);
  return Math.trunc((pct * 255) / 100);
}

/**
 * @param {any[]} draws
 * @param {any} state
 * @param {any} lcd
 * @param {any} policy
 * @returns {void}
 */
function appendTitleIdleOverlays(draws, state, lcd, policy) {
  const o = ROP2_TITLE_OVERLAYS;
  const frm = Number.isInteger(state.frm) ? state.frm : 0;
  const fadeAlpha = titleIdleFadeAlpha255(frm);
  const useFade = fadeAlpha !== o.press.alpha
    && applyRoP2Patch(resolveRoP2PatchPolicy(policy ?? state?.policy), 'ROP2-B20', 'Title_Render:apply-prompt-fade-alpha', { frm, alpha: fadeAlpha });
  if (lcd === ROP2_TITLE_LCD && !useFade) {
    draws.push(o.prompt, o.press, o.version, o.grade);
    return;
  }
  const d = o.deltas;
  const isRef = lcd === ROP2_TITLE_LCD;
  const promptY = isRef ? o.prompt.y : lcd.H + d.promptDyFromBottom;
  const pressY = isRef ? o.press.y : lcd.H + d.pressDyFromBottom;
  draws.push(
    useFade
      ? { kind: 'text', text: o.prompt.text, color: o.prompt.color, x: lcd.CX, y: promptY, mode: 'center', alpha: fadeAlpha }
      : { kind: 'text', text: o.prompt.text, color: o.prompt.color, x: lcd.CX, y: promptY, mode: 'center' },
    { kind: 'image', bank: o.press.bank, child: o.press.child, x: lcd.CX, y: pressY, anchor: o.press.anchor, alpha: useFade ? fadeAlpha : o.press.alpha },
    isRef ? o.version : { kind: 'text', text: o.version.text, color: o.version.color, x: lcd.CX, y: d.versionY, mode: 'center' },
    isRef ? o.grade : { kind: 'image', bank: o.grade.bank, child: o.grade.child, x: lcd.W, y: o.grade.y, anchor: o.grade.anchor, alpha: o.grade.alpha },
  );
}

/**
 * @param {any} state
 * @param {TitleLcdPolicyWords} opts
 * @returns {any}
 */
export function describeRoP2TitleDraw(state = {}, opts = {}) {
  const { lcdW, lcdH, policy } = opts;
  const mot = Number.isInteger(state.mot) ? state.mot : 0;
  const cell = Number.isInteger(state.cell) ? state.cell : 0;
  requirePlan(mot >= 0 && mot <= 3, `bad title motion ${mot}`);
  const lcd = lcdW === undefined && lcdH === undefined ? ROP2_TITLE_LCD : rop2TitleLcd(lcdW ?? ROP2_TITLE_LCD.W, lcdH ?? ROP2_TITLE_LCD.H);
  const draws = [
    { kind: 'clear', x: 0, y: 0, w: lcd.W, h: lcd.H, color: '#000000' }, // 0x38688 DM_FillRectRGB rgb 0
    { kind: 'sprite', sprite: 'TITLE', action: mot, dir: 0, cell, x: lcd.CX, y: lcd.CY, flags: 0x12 }, // 0x386c4/0x386cc
  ];
  if (mot === ROP2_TITLE_OVERLAYS.onlyMotion) {
    appendTitleIdleOverlays(draws, state, lcd, policy);
  }
  return { kind: 'rop2-title', mot, cell, draws };
}

/** Main-menu frame (MenuFrame_Render 0x63e24): black clear + s/SPR_TITLE
 *  action 3 backdrop (cell NOT auto-advanced — drawBack 0x63a7c stores
 *  without +1), then the six label rows. `state`: {backdropCell, rowMots[6],
 *  rowCells[6]}. `{lcdW,lcdH}` = the LIVE display words (MenuFrame_Render
 *  reads _lcdG for the clear and the (CX+X[i], CY+Y[i]) row origins; the
 *  frozen ROP2_MAIN_MENU_ROWS stay the 240x400 reference instance). */
/** MenuFrame_drawBack 0x639f8 alone: the black clear (0x63a30 DM_FillRectRGB)
 *  + the s/SPR_TITLE action-3 backdrop at (CX,CY) flags 0x12 (0x63a6c
 *  `mov r2,#3`, cell stored back WITHOUT +1 0x63a7c). MenuFrame_Render
 *  paints it under the six rows, and GameMenu_drawBack 0x48378 calls it
 *  FIRST under every title-side sub-menu frame (_bInGame == 0) — so a
 *  sub-menu blends over a fresh backdrop each frame, never over its own last
 *  frame, and the rows are NOT part of that base. */
/**
 * @param {{ backdropCell?: number }} opts
 * @param {TitleLcdWords} lcdOpts
 * @returns {any}
 */
export function describeRoP2MenuFrameBackDraw(opts = {}, lcdOpts = {}) {
  const { backdropCell = 0 } = opts;
  const { lcdW, lcdH } = lcdOpts;
  const lcd = lcdW === undefined && lcdH === undefined ? ROP2_TITLE_LCD : rop2TitleLcd(lcdW ?? ROP2_TITLE_LCD.W, lcdH ?? ROP2_TITLE_LCD.H);
  return {
    kind: 'rop2-menu-frame-back',
    draws: [
      { kind: 'clear', x: 0, y: 0, w: lcd.W, h: lcd.H, color: '#000000' }, // drawBack 0x63a30
      { kind: 'sprite', sprite: 'TITLE', action: ROP2_TITLE_MOTIONS.staticBackdrop, dir: 0, cell: backdropCell | 0, x: lcd.CX, y: lcd.CY, flags: 0x12 }, // 0x63a6c mov r2,#3
    ],
  };
}

/**
 * @param {any} state
 * @param {TitleLcdWords} opts
 * @returns {any}
 */
export function describeRoP2MainMenuDraw(state = {}, opts = {}) {
  const { lcdW, lcdH } = opts;
  const mots = state.rowMots ?? [];
  const cells = state.rowCells ?? [];
  requirePlan(mots.length === 6 && cells.length === 6, 'main menu needs 6 row mots + 6 row cells');
  const lcd = lcdW === undefined && lcdH === undefined ? ROP2_TITLE_LCD : rop2TitleLcd(lcdW ?? ROP2_TITLE_LCD.W, lcdH ?? ROP2_TITLE_LCD.H);
  const draws = describeRoP2MenuFrameBackDraw({ backdropCell: state.backdropCell ?? 0 }, { lcdW, lcdH }).draws; // MenuFrame_drawBack 0x639f8
  for (let i = 0; i < 6; i += 1) {
    const r = ROP2_MAIN_MENU_ROWS[i];
    const x = lcd === ROP2_TITLE_LCD ? r.origin.x : lcd.CX + ROP2_MAIN_MENU_X[i];
    const y = lcd === ROP2_TITLE_LCD ? r.origin.y : lcd.CY + ROP2_MAIN_MENU_Y[i];
    draws.push({ kind: 'sprite', sprite: 'MAIN', action: mots[i] | 0, dir: 0, cell: cells[i] | 0, x, y, flags: 0x12 });
  }
  return { kind: 'rop2-main-menu', draws };
}

/** Start-menu frame. `subTitle` = _iSubTitleIndex (null -> no strip).
 *  Backdrop is the notebook `menu-backdrop` MARKER (GameMenu_drawBack
 *  0x47fd4) — the title painter audits it but never paints it; the host
 *  paints the proven menu-frame ops (backdrop-blend + backdrop-scanlines +
 *  covers) underneath via paintRoP2HostBackdrop (host/backdrop.js). */
/**
 * @param {{ sel?: number, texts?: string[], subTitle?: (number|null), subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2StartMenuDraw(opts = {}) {
  const { sel = 0, texts = [], subTitle = 0, subCell = 0, lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const g = rop2StartMenuGeom(lcd);
  requirePlan(texts.length === g.count, 'start menu needs 4 labels');
  /** @type {any[]} */ const draws = [{ kind: 'menu-backdrop' }];
  if (subTitle !== null) draws.push(subTitleOp(subTitle, subCell, lcd));
  for (let i = 0; i < g.count; i += 1) {
    const y = g.rowYs[i];
    const s = i === sel;
    draws.push({ kind: 'sel-rect', x: g.rect.centreX, y, w: s ? g.rect.wSelected : g.rect.wUnselected, h: g.rect.h, anchor: g.rect.anchor, selected: s }); // 0x73fec drawMenuSelRect
    draws.push({ kind: 'text', x: g.text.x, y: y + g.text.dy, text: texts[i], color: s ? g.text.colorSelected : g.text.colorUnselected, mode: g.text.mode }); // 0x7403c HF_DrawTextAnchorH
  }
  return { kind: 'rop2-start-menu', sel, draws };
}

/** Confirm popup frame (NewGame_Render 0x75650 order). `bodyText` is the raw
 *  t/T_MAINM string (';' breaks lines). `rowLabels` = caller [yes, no]
 *  strings (t/T_SYS 0/1; delete-notice: ['OK']). `infoLines` = caller
 *  [floor/room, hero/time] strings, or null when the pre-game save readers
 *  cannot supply them (the frame still paints; the plan notes
 *  'save-info-unavailable' BY NAME instead of inventing the values). */
/** `{lcdW,lcdH}` threads the LIVE display words (native NewGame_Render reads
 *  _lcdG for every rect); omitted = the 240x400 reference geometry. */
/**
 * @param {{ sel?: number, bodyText?: string, deleteNotice?: boolean, subTitle?: (number|null), subCell?: number, rowLabels?: any, infoLines?: any, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2ConfirmDraw(opts = {}) {
  const { sel = 1, bodyText = '', deleteNotice = false, subTitle = null, subCell = 0, rowLabels = null, infoLines = null, lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const c = lcd === ROP2_TITLE_LCD ? ROP2_CONFIRM_POPUP : rop2ConfirmPopupGeom(lcd);
  /** @type {any[]} */ const draws = [{ kind: 'menu-backdrop' }]; // GameMenu_drawBack @0x75664 — host paints it (see start-menu note)
  if (subTitle !== null) draws.push(subTitleOp(subTitle, subCell, lcd)); // 0x75668
  draws.push({ kind: 'round-frame', x: c.info.x, y: c.info.y, w: c.info.w, h: c.info.h }); // 0x7566c
  /** @type {string[]} */ const notes = [];
  const info = Array.isArray(infoLines) ? infoLines.filter((s) => String(s ?? '').length > 0) : [];
  if (info.length === 0) notes.push('save-info-unavailable:floor/room/time (pre-game save readers)');
  else {
    info.slice(0, 2).forEach((text, i) => draws.push({
      kind: 'text', x: c.infoLines.x, y: i === 0 ? c.infoLines.y0 : c.infoLines.y1,
      text: String(text), color: c.infoLines.color, mode: c.infoLines.mode,
    })); // 0x7575c / 0x75830 HF_DrawTextAnchorH mode 1
  }
  draws.push({ kind: 'popup-frame', ...c.band }); // 0x75840 drawPopupFrame_XYWH
  const lines = String(bodyText).split(';').filter((s) => s.length > 0);
  const msgY = deleteNotice ? c.noticeMsgY : c.msg.y;
  lines.forEach((text, i) => draws.push({ kind: 'text', x: c.msg.x, y: msgY + i * c.msg.lineHeight, text, color: c.msg.color, mode: c.msg.mode })); // 0x75864 drawPopupOnlyMsgY
  const zone = deleteNotice ? c.rows.deleteNotice : null;
  const rowXs = deleteNotice ? [zone.x] : [c.rows.entry0x, c.rows.entry1x];
  rowXs.forEach((x, i) => draws.push({
    kind: 'sel-rect',
    x: x + c.rows.w / 2,
    y: c.rows.y,
    w: c.rows.w,
    h: c.rows.h,
    anchor: 0x11,
    // NewGame_Render @0x75a20 passes selected=1 to MenuFrame_drawMenuSelRect (0x75a3c)
    selected: Boolean(deleteNotice || i === sel),
  }));
  const labels = Array.isArray(rowLabels) ? rowLabels : [];
  if (deleteNotice) {
    if (String(labels[0] ?? '').length > 0) {
      draws.push({ kind: 'text', x: c.noticeLabel.x, y: c.noticeLabel.y, text: String(labels[0]), color: c.noticeLabel.color, mode: c.noticeLabel.mode }); // 0x75a50 Text(0,16)
    }
  } else {
    const xs = [c.rowLabels.x0, c.rowLabels.x1];
    labels.slice(0, 2).forEach((label, i) => {
      if (String(label ?? '').length === 0) return;
      draws.push({
        kind: 'text', x: xs[i], y: c.rowLabels.y, text: String(label),
        color: i === sel ? c.rowLabels.colorSelected : c.rowLabels.colorUnselected, mode: c.rowLabels.mode,
      }); // 0x75950 HF_DrawTextAnchorH mode 1
    });
  }
  return { kind: 'rop2-confirm', sel, deleteNotice, draws, notes };
}

/**
 * @param {number} action
 * @param {number} cell
 * @param {TitleLcd} lcd
 * @returns {any}
 */
function subTitleOp(action, cell = 0, lcd = ROP2_TITLE_LCD) {
  requirePlan(Number.isInteger(action) && action >= 0 && action < ROP2_SUBTITLE.actions, `bad sub-title index ${action}`);
  requirePlan(Number.isInteger(cell) && cell >= 0 && cell < ROP2_SUBTITLE.cells, `bad sub-title cell ${cell}`);
  return {
    kind: 'sprite',
    sprite: 'M_SUB',
    action,
    dir: 0,
    cell,
    x: lcd.CX,
    y: lcd.CY - 0x4e,
    flags: ROP2_SUBTITLE.flags,
  };
}

/* --------------------------------------------------------------- validate */

/** Missing-art messages for one `sprite` op (validateRoP2TitleAssets). */
/**
 * @param {any} d
 * @param {TitleAssets} assets
 * @param {string[]} missing
 * @returns {void}
 */
function collectTitleSpriteMissing(d, assets, missing) {
  const rec = assets.sprites?.[d.sprite];
  if (!rec) { missing.push(`sprite ${d.sprite}`); return; }
  if (getMaxFrame(rec, d.action, d.dir) < 0) missing.push(`${d.sprite}: action ${d.action} out of range`);
  const images = assets.spriteImages?.[d.sprite];
  if (!Array.isArray(images) || images.length === 0) { missing.push(`${d.sprite} container`); return; }
  let expected = null;
  if (d.sprite === 'MAIN') expected = 40;
  else if (d.sprite === 'TITLE') expected = 4;
  else if (d.sprite === 'M_SUB') expected = ROP2_SUBTITLE.actions;
  if (expected !== null && rec.actions.length !== expected) missing.push(`${d.sprite} action count ${rec.actions.length} != ${expected}`);
}

/** Missing-art messages for one `image` op (validateRoP2TitleAssets). */
/**
 * @param {any} d
 * @param {TitleAssets} assets
 * @param {string[]} missing
 * @returns {void}
 */
function collectTitleImageMissing(d, assets, missing) {
  const bank = assets.banks?.[d.bank];
  const img = Array.isArray(bank) ? bank[d.child] : null;
  if (!img) missing.push(`bank ${d.bank}[${d.child}]`);
  else if (!(img.width > 0 && img.height > 0)) missing.push(`bank ${d.bank}[${d.child}] zero-size`);
}

/** Missing-art messages for one `text` op (validateRoP2TitleAssets). */
/**
 * @param {any} d
 * @param {string[]} missing
 * @returns {void}
 */
function collectTitleTextMissing(d, missing) {
  if (typeof d.text !== 'string' || d.text.length === 0) missing.push(`text op with empty label at (${d.x},${d.y})`);
}

/** Fail closed: every sprite/image binding the plan references must exist
 *  and every action must be in range — a malformed art binding THROWS, it
 *  never paints nothing silently.
 *  `assets` = {banks:{PRESS:[c0], GRADE:[c0]}, sprites:{TITLE,MAIN,M_SUB}:
 *  parsed records, spriteImages:{TITLE:[child...], MAIN:[...], M_SUB:[...]}}. */
/**
 * @param {any} ops
 * @param {TitleAssets} assets
 * @returns {boolean}
 */
export function validateRoP2TitleAssets(ops, assets = {}) {
  /** @type {string[]} */ const missing = [];
  for (const d of ops.draws) {
    if (d.kind === 'sprite') collectTitleSpriteMissing(d, assets, missing);
    else if (d.kind === 'image') collectTitleImageMissing(d, assets, missing);
    else if (d.kind === 'text') collectTitleTextMissing(d, missing);
  }
  if (missing.length) throw new Error(`rop2 title art unavailable: ${missing.join(', ')}`);
  return true;
}

/* ------------------------------------------------------------------ paint */

/**
 * @param {any} ctx
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @param {number} alpha
 * @returns {void}
 */
function blit(ctx, image, x, y, alpha = 1) {
  // alpha === 1 delegates without an alpha255 override so a pre-set
  // ctx.globalAlpha (< 1) survives the fallback draw untouched; any other
  // alpha goes through blitRop2Image, which multiplies prevAlpha itself.
  if (alpha === 1) {
    blitRop2Image(ctx, image, x, y);
    return;
  }
  blitRop2Image(ctx, image, x, y, { alpha255: Math.round(Math.max(0, Math.min(1, alpha)) * 255) });
}

/**
 * Title-family SP_drawSprite placement pass-through.
 * Redundant now that the engine rule in drawSpriteCell uniformly centres every
 * wide part on its footprint (SP_drawSprite 0x71fc4 -> DM_DrawEffect 0x3662c
 * -> GM_DrawEffectClip 0x4bcc0 -> leaves 0x51b04/0x50010 anchor 0x12 ->
 * GM_CalcAnchor 0x4ad64: x -= w>>1, y -= h>>1). Kept for interface compatibility.
 */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {TitleAssets} assets
 * @param {any[]} audit
 * @returns {void}
 */
function paintTitleTextOp(ctx, d, assets, audit) {
  const w = rop2HfGetWidth(d.text);
  const drawX = d.mode === 'center' ? d.x - (w >> 1) : d.x;
  const font = assets.font;
  const alpha = (d.alpha ?? 0xff) / 0xff;
  const prevAlpha = ctx.globalAlpha;
  if (alpha !== 1) ctx.globalAlpha = prevAlpha * alpha;
  try {
    if (font?.layout && font?.drawPage) {
      const laid = font.layout(d.text, { font: font.font, width: 1000, maxLines: 1, lineHeight: ROP2_POPUP_LINE_PITCH, defaultColor: d.color });
      const page = laid?.pages?.[0];
      if (page) font.drawPage(ctx, font.font, page, drawX, d.y, { lineHeight: ROP2_POPUP_LINE_PITCH });
    } else {
      ctx.fillStyle = d.color;
      ctx.textBaseline = 'top';
      ctx.fillText(d.text, drawX, d.y);
    }
  } finally {
    ctx.globalAlpha = prevAlpha;
  }
  audit.push({ kind: 'text', x: drawX, y: d.y, text: d.text });
}

/**
 * @param {any} part
 * @returns {any}
 */
export function placeRoP2TitlePart(part) {
  return part;
}

/** One `sprite` draw op: resolve the cell, paint every part (wide parts via
 *  `paintWidePartOp`, mirror/plain via the rop2-draw blit), and append the
 *  audit entry. Extracted from paintRoP2TitlePlan to keep it within the
 *  qa-standards ceilings; validation order and audit shape are unchanged. */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {TitleAssets} assets
 * @param {any[]} audit
 * @returns {void}
 */
function paintTitleSpriteOp(ctx, d, assets, audit) {
  const rec = assets.sprites[d.sprite];
  const images = assets.spriteImages[d.sprite];
  const frame = drawSpriteCell(rec, [{ children: images.map((/** @type {any} */ c) => ({ width: c.width, height: c.height })) }],
    { action: d.action, dir: d.dir, cell: resolveDrawnCell(rec, d.action, d.dir, d.cell).drawnCell, x: d.x, y: d.y, flags: d.flags });
  let n = 0;
  const boxes = [];
  for (const rawPart of frame.parts) {
    const part = placeRoP2TitlePart(rawPart);
    const surface = images[part.child];
    if (!surface) throw new Error(`rop2 title paint: ${d.sprite} child ${part.child} missing`);
    if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) {
      throw new Error(`rop2 title paint: ${d.sprite} child ${part.child} part box unresolved (no child w/h)`);
    }
    // All SP_drawSprite calls hardcode anchor 0x12 (@0x72184/@0x72194).
    // drawSpriteCell centres every wide part on its footprint natively.
    blitRop2SpritePart(ctx, part, surface, { paintWidePartOp, tag: 'title' });
    boxes.push({ child: part.child, left: part.left, top: part.top, w: part.boxW ?? part.width, h: part.boxH ?? part.height });
    n += 1;
  }
  audit.push({ kind: 'sprite', sprite: d.sprite, action: d.action, parts: n, boxes });
}

/** One `image` draw op (paintRoP2TitlePlan): anchor-place and blit. */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {TitleAssets} assets
 * @param {any[]} audit
 * @returns {void}
 */
function paintTitleImageOp(ctx, d, assets, audit) {
  const img = assets.banks[d.bank][d.child];
  const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor);
  blit(ctx, img, x, y, (d.alpha ?? 0xff) / 0xff);
  audit.push({ kind: 'image', bank: d.bank, child: d.child, x: Math.round(x), y: Math.round(y) });
}

/** One `sel-rect` draw op (paintRoP2TitlePlan): MenuFrame_drawMenuSelRect. */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {any[]} audit
 * @returns {void}
 */
function paintTitleSelRectOp(ctx, d, audit) {
  const c = d.selected ? ROP2_SEL_RECT_COLORS.selected : ROP2_SEL_RECT_COLORS.unselected;
  const [x] = applyAnchor(d.x, d.y, d.w, d.h, d.anchor);
  assertAlphaPct(ROP2_SEL_RECT_COLORS.alphaPct, 'drawMenuSelRect @0x62e94 mov ip,#0x64'); // PERCENT 100 (never /0xff — 0x64 is not a byte)
  // drawSelRectColor body 0x62da8..0x62dbc + edge bands 0x62dcc..0x62e38, 565-exact
  rop2MenuFrameSelRectColor(ctx, x, d.y, d.w, d.h, 0, c.body, c.edges, ROP2_SEL_RECT_COLORS.alphaPct);
  audit.push({ kind: 'sel-rect', x, y: d.y, w: d.w, h: d.h, selected: !!d.selected });
}

/** One `scrollbar` draw op (paintRoP2TitlePlan): MenuFrame_drawScrollBar. */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {any[]} audit
 * @returns {void}
 */
function paintTitleScrollbarOp(ctx, d, audit) {
  const total = Math.max(1, (d.maxPage | 0) + 1);
  const cur = Math.max(1, Math.min(total, (d.page | 0) + 1));
  const step = Math.trunc(d.len / total); // __aeabi_idiv @0x62294 — no clamp
  const thumbY = cur === total ? d.y + d.len - step : d.y + (cur - 1) * step;
  rop2MenuFrameScrollBar(ctx, d.x, d.y, total, cur, d.len); // MenuFrame_drawScrollBar @0x62270, 565-exact
  audit.push({ kind: 'scrollbar', x: d.x, y: d.y, len: d.len, total, cur, step, thumbY });
}

/** Execute a frozen title/menu plan on a 2D context (240x400 logical).
 *  Centre math mirrors HF_DrawTextAnchorH mode 1: x -= HF_GetWidth/2 via
 *  rope2TextWidth (native advance sum). */
/**
 * @param {any} ctx
 * @param {any} ops
 * @param {TitleAssets} assets
 * @returns {any}
 */
export function paintRoP2TitlePlan(ctx, ops, assets = {}) {
  validateRoP2TitleAssets(ops, assets);
  ctx.save();
  const audit = [];
  for (const d of ops.draws) {
    switch (d.kind) {
      case 'clear':
        dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.color); // DM_FillRectRGB, 565-exact colour
        audit.push({ kind: 'clear' });
        break;
      case 'menu-backdrop':
        audit.push({ kind: 'menu-backdrop' }); // MARKER only — the host paints GameMenu_drawBack @0x47fd4 underneath (paintRoP2HostBackdrop); this painter never paints it
        break;
      case 'sprite': {
        paintTitleSpriteOp(ctx, d, assets, audit);
        break;
      }
      case 'image': {
        paintTitleImageOp(ctx, d, assets, audit);
        break;
      }
      case 'text': {
        paintTitleTextOp(ctx, d, assets, audit);
        break;
      }
      case 'sel-rect': {
        paintTitleSelRectOp(ctx, d, audit);
        break;
      }
      case 'popup-frame': {
        paintRoP2PopupFrameStyle1(ctx, d);
        audit.push({ kind: 'popup-frame', x: d.x, y: d.y, w: d.w, h: d.h });
        break;
      }
      case 'round-frame': {
        paintRoP2RoundLineRect(ctx, d);
        audit.push({ kind: 'round-frame', x: d.x, y: d.y, w: d.w, h: d.h });
        break;
      }
      case 'alpha-rect': {
        alphaFraction({ alphaPct: d.alphaPct }, 'title alpha-rect');
        dmFillRectAlphaRGB(ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.rgb);
        audit.push({ kind: 'alpha-rect', x: d.x, y: d.y, w: d.w, h: d.h, rgb: d.rgb });
        break;
      }
      case 'dsc-box': {
        // MenuFrame_drawItemDscBox @0x628cc (y): edges first (sides from
        // y+3 + the LCD bottom row, 0x4b4d4b), rows y..y+2, then the 0x080808
        // body (y+3, H-y) — all PERCENT 0x3c, 565-exact. The box always
        // spans the LCD width and runs to its bottom.
        if (d.x !== 0) throw new Error(`rop2 title paint: dsc-box x ${d.x} (drawItemDscBox has no x argument)`);
        rop2MenuFrameItemDscBox(ctx, d.y);
        audit.push({ kind: 'dsc-box', x: d.x, y: d.y, w: d.w, h: d.h });
        break;
      }
      case 'scrollbar': {
        paintTitleScrollbarOp(ctx, d, audit);
        break;
      }
      case 'line': {
        // DM_DrawLine @0x37db0 — the port only emits axis-aligned 1px
        // lines; endpoints inclusive (the help grid's far ends are the
        // native x2/y2 words, e.g. 214/315/256).
        dmFillRectRGB(ctx, Math.min(d.x1, d.x2), Math.min(d.y1, d.y2),
          Math.abs(d.x2 - d.x1) + 1, Math.abs(d.y2 - d.y1) + 1, d.color);
        audit.push({ kind: 'line', x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2 });
        break;
      }
      default:
        throw new Error(`rop2 title paint: unknown op ${d.kind}`);
    }
  }
  ctx.restore();
  return { kind: ops.kind, audit };
}

/** MenuFrame_drawRoundLineRect 0x627bc: 1px outline in colourA + inset fill
 *  in colourB, BOTH at alpha percent 0x32 (ldrb [sp,#0x58] 0x627c4), over
 *  five DM_FillRectAlphaRGB calls (0x62804/0x62858/0x6287c/0x628c0 + the tail
 *  fill). Despite the name the code draws square corners — the port paints
 *  what the code does. Callers pass (x, y, w, h); colours are the decoded
 *  stack words (0x374430 + 0x7d846a 0x748f4/0x75a94, confirmed at the hub
 *  0x74504, confirm 0x75694, and char 0x2fda8 call sites). */
export const ROP2_ROUND_LINE_RECT = Object.freeze({
  edge: '#374430', fill: '#7d846a', alphaPct: 0x32,
});
/**
 * @param {any} ctx
 * @param {{ x: number, y: number, w: number, h: number }} rect
 * @returns {void}
 */
export function paintRoP2RoundLineRect(ctx, rect) {
  const { x, y, w, h } = rect;
  alphaFraction({ alphaPct: ROP2_ROUND_LINE_RECT.alphaPct }, 'drawRoundLineRect @0x627c4 ldrb alphaPct'); // PERCENT domain — divisor chosen from the field name
  // top / left / right / bottom edges then the inset tail fill (0x62804..0x628c0), 565-exact
  rop2MenuFrameRoundLineRect(ctx, x, y, w, h, ROP2_ROUND_LINE_RECT.edge, ROP2_ROUND_LINE_RECT.fill, ROP2_ROUND_LINE_RECT.alphaPct);
}

/** drawPopupFrame_XYWH 0x62618 style-1 bands (shared helper — acquisition.js
 *  uses the identical band table at a different rect). */
/**
 * @param {any} ctx
 * @param {{ x: number, y: number, w: number, h: number, alphaPct: number }} rect
 * @returns {void}
 */
export function paintRoP2PopupFrameStyle1(ctx, rect) {
  const { x, y, w, h, alphaPct } = rect;
  alphaFraction({ alphaPct }, 'drawPopupFrame @0x627a8 mov ip,#0x50'); // PERCENT domain — divisor chosen from the field name
  // y..y+2 #898989/#575757/#292929, body (y+3, h-6), then the mirrored rows —
  // MenuFrame_drawPopupFrame_XYWH style 1 (@0x62618), 565-exact.
  rop2MenuFramePopupXYWH(ctx, x, y, w, h, 1, alphaPct);
}

/* --------------------------------------- title rows 2/3/4/5 (help/net/cash) */

// Popup ';' pitch — the native HF row advance HEIGHT_HAN+5 = 16
// (ROP2_POPUP_LINE_PITCH above: @0x55360 / @0x62f40 / @0x6304c). The old 15
// was the MenuFrame_setFramePopupList FRAME-STASH height formula (@0x613d4
// `smulbb` 15xlines + lines>>4 + 4 -> h=19/34 — the _popMsg rect height, NOT
// the drawn step); reading it as the line step is audit
// popup-multiline-pitch-15: a ';' body's 2nd+ line sat 1px/line too high vs
// the ONE HF call the ORIGINAL makes. text.js LINE_HEIGHT is the same 16.
const TITLE_ROW_LINE_STEP = ROP2_POPUP_LINE_PITCH;

/** NetMenu consent/failure popups (states 0/1/60, NetMenu_Render 0x6c32c):
 *  drawSubMenuTitle (subtitle 3 'network') -> drawPopupFrame_XYWH(0,
 *  CY-0x3f=137, W, 0x54=84, style 1, alpha 0x50) 0x6c360 ->
 *  drawPopupOnlyMsgY (white, _popMsg stash, H2 centred CX, W-0x14) 0x6c398
 *  at msgY 158 (state!=1: CY-0x3f+0x15) / 168 (state 1: +0x1f) -> two
 *  sel-rects (CX-0x2d=75 / CX+0x2d=165, CY+0x2e=246, 66, 16, 0x11) with
 *  selected = _isAskConn / 1-_isAskConn 0x6c3d4/0x6c410 -> labels
 *  Text(0,0)='예' / Text(0,1)='아니오' at (75/165, CY+0x31=249), selected
 *  white (mvn #0xff000000) vs 0x4c4c4c (literal 0x6c620) 0x6c45c/0x6c4a0 ->
 *  drawCancel. Touch (checkTouchPoint 0x6a740, selectClear first): LEFT
 *  (CX-0x4e=42, 246, 66, 16) / RIGHT (CX+0xc=132, 246, 66, 16), two-tap on
 *  _isAskConn (0 = cursor on 아니오, default via ChangeNetState(0) 0x6aa30;
 *  1 = cursor on 예). State texts (setPopupMsg 0x6aa30/0x6aa54, bank 4):
 *  0 -> T_MAINM[23] consent, 1 -> T_MAINM[26] retry, 60 -> T_MAINM[38]. */
export const ROP2_NET_POPUP = Object.freeze({
  subTitle: 3,
  band: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY - 0x3f, w: ROP2_TITLE_LCD.W, h: 0x54, style: 1, alphaPct: 0x50 }),
  msg: Object.freeze({ x: ROP2_TITLE_LCD.CX, y0: ROP2_TITLE_LCD.CY - 0x3f + 0x15, y1: ROP2_TITLE_LCD.CY - 0x3f + 0x1f, color: '#ffffff', mode: 'center', lineHeight: TITLE_ROW_LINE_STEP }),
  rows: Object.freeze({ y: ROP2_TITLE_LCD.CY + 0x2e, h: 0x10, w: 0x42, x0: ROP2_TITLE_LCD.CX - 0x2d, x1: ROP2_TITLE_LCD.CX + 0x2d, anchor: 0x11 }),
  labels: Object.freeze({ y: ROP2_TITLE_LCD.CY + 0x31, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
  zones: Object.freeze({
    yes: Object.freeze({ x: ROP2_TITLE_LCD.CX - 0x4e, y: ROP2_TITLE_LCD.CY + 0x2e, w: 0x42, h: 0x10 }),
    no: Object.freeze({ x: ROP2_TITLE_LCD.CX + 0x0c, y: ROP2_TITLE_LCD.CY + 0x2e, w: 0x42, h: 0x10 }),
  }),
  bodyBank: 't/T_MAINM',
  bodyIds: Object.freeze({ consent: 23, failed: 26, limit: 38 }),
});

/** ROP2_NET_POPUP re-derived from the LIVE _lcdG quad (same deltas: band
 *  0x6c360, msg 0x6c398, rows/labels/zones as cited on the const). The
 *  connect-prompt words of the OTHER net states (2..: connecting/save/load/
 *  fail notices, drawn via Text_getText(6,..) inside NetMenu_Render
 *  0x6bdf0-0x6bf68) live in bank 6 = t/T_SKT (NetMenu_Init 0x6c7a8
 *  Text_loadText(6,'t/T_SKT' 0x865f0)); the title row-3 route only ever
 *  enters states 0/1/60, which read t/T_MAINM (title-rows-wiring §3). */
export const ROP2_NET_PROMPT_BANK = 't/T_SKT'; // NetMenu_Init bank 6 (record 1109, 1045 B, 14 entries)
/**
 * @param {TitleLcd} lcd
 * @returns {any}
 */
export function rop2NetPopupGeom(lcd = ROP2_TITLE_LCD) {
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_NET_POPUP,
    band: Object.freeze({ x: 0, y: CY - 0x3f, w: W, h: 0x54, style: 1, alphaPct: 0x50 }),
    msg: Object.freeze({ x: CX, y0: CY - 0x3f + 0x15, y1: CY - 0x3f + 0x1f, color: '#ffffff', mode: 'center', lineHeight: ROP2_POPUP_LINE_PITCH }),
    rows: Object.freeze({ y: CY + 0x2e, h: 0x10, w: 0x42, x0: CX - 0x2d, x1: CX + 0x2d, anchor: 0x11 }),
    labels: Object.freeze({ y: CY + 0x31, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
    zones: Object.freeze({
      yes: Object.freeze({ x: CX - 0x4e, y: CY + 0x2e, w: 0x42, h: 0x10 }),
      no: Object.freeze({ x: CX + 0x0c, y: CY + 0x2e, w: 0x42, h: 0x10 }),
    }),
  });
}

/** Cash-shop offline/failure popup (NetMenu state 35, drawCash 0x6b788):
 *  Text(7,11)=T_CASH[11] + Text(0,0)/Text(0,1) via NetMenu_drawTwoSel 0x6af3c
 *  with (msgY 197, frame (0, CY-0x2c=156, W, 0x7a=122) style 1 alpha 0x50,
 *  msg at x 20 W-40-width H2 mode 0, rows CX∓0x26=82/158 w 0x40=64 h 0x11=17
 *  anchor 0x11 at y 312, labels at 315, selected white vs 0x4c4c4c literal
 *  0x6b14c, cursor _isCashBuy 0xa33c4) -> drawCancel. The subtitle strip
 *  (action 10, left by the row-4 arm 0x63950) DOES draw: NetMenu_drawCash
 *  calls drawSubMenuTitle BEFORE its state switch (0x6b164), and the
 *  state-35 dispatch slot (0x6ba98) lands in drawCash (0x6bcb8).
 *  Touch (states 31-35 arm 0x6a574, selectClear first): (CX-0x46=50,
 *  CY+0x6f=311, 64, 17) / (CX+6=126, 311, 64, 17), two-tap on _isCashBuy —
 *  NOTE the zones sit 1px ABOVE the drawn rects (311 vs 312), pinned as
 *  the code has it. */
export const ROP2_CASH_OFFLINE = Object.freeze({
  subTitle: 10,
  band: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY - 0x2c, w: ROP2_TITLE_LCD.W, h: 0x7a, style: 1, alphaPct: 0x50 }),
  msg: Object.freeze({ x: 20, y: ROP2_TITLE_LCD.CY - 0x03, color: '#ffffff', mode: 'left', lineHeight: TITLE_ROW_LINE_STEP }),
  rows: Object.freeze({ y: 312, h: 0x11, w: 0x40, x0: ROP2_TITLE_LCD.CX - 0x26, x1: ROP2_TITLE_LCD.CX + 0x26, anchor: 0x11 }),
  labels: Object.freeze({ y: 315, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
  // ORIGINAL-BUG P2-S07-30: NetMenu_checkTouchPoint @0x6a5a4 uses CY+111=311 for states 31..35, accepting row 311 above painted confirmations 33/34 at 312
  // ORIGINAL-BUG P2-S23-13: the inclusive h=17 hit boxes cover Y311..328 while states 33..35 paint 17 rows at Y312..328; row 311 is interactive, Y329 is not
  zones: Object.freeze({
    yes: Object.freeze({ x: ROP2_TITLE_LCD.CX - 0x46, y: ROP2_TITLE_LCD.CY + 0x6f, w: 0x40, h: 0x11 }),
    no: Object.freeze({ x: ROP2_TITLE_LCD.CX + 0x06, y: ROP2_TITLE_LCD.CY + 0x6f, w: 0x40, h: 0x11 }),
  }),
  bodyBank: 't/T_CASH',
  bodyId: 11,
});

/** ROP2_CASH_OFFLINE re-derived from the LIVE _lcdG quad (band 0x6bd84 arm,
 *  rows 312=CY+0x70/labels 315=CY+0x73, zones 0x6a574 — msg x 20 is the
 *  literal drawCash left margin, its strWidth W-40 follows the live W). */
/**
 * @param {TitleLcd} lcd
 * @returns {any}
 */
export function rop2CashOfflineGeom(lcd = ROP2_TITLE_LCD) {
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_CASH_OFFLINE,
    band: Object.freeze({ x: 0, y: CY - 0x2c, w: W, h: 0x7a, style: 1, alphaPct: 0x50 }),
    msg: Object.freeze({ x: 20, y: CY - 0x03, color: '#ffffff', mode: 'left', lineHeight: ROP2_POPUP_LINE_PITCH, strWidth: W - 40 }),
    rows: Object.freeze({ y: CY + 0x70, h: 0x11, w: 0x40, x0: CX - 0x26, x1: CX + 0x26, anchor: 0x11 }),
    labels: Object.freeze({ y: CY + 0x73, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
    zones: Object.freeze({
      yes: Object.freeze({ x: CX - 0x46, y: CY + 0x6f, w: 0x40, h: 0x11 }),
      no: Object.freeze({ x: CX + 0x06, y: CY + 0x6f, w: 0x40, h: 0x11 }),
    }),
  });
}

/** NetMenu state 30, the real cash-shop landing rendered by drawCash
 *  0x6b30c.  The two rows are local catalog purchases; only the subsequent
 * network purchase attempt is unavailable in the web build. */
export const ROP2_CASH_SHOP = Object.freeze({
  subTitle: 10,
  count: 2,
  rows: Object.freeze({ x: ROP2_TITLE_LCD.CX - 0x47, y: ROP2_TITLE_LCD.CY - 0x33, w: 0x8e, h: 0x16, step: 0x1c, alphaPct: 0x46 }),
  icon: Object.freeze({ bank: 'I', child0: 130, x: ROP2_TITLE_LCD.CX - 0x34, dy: 0x0b, anchor: 0x12 }),
  name: Object.freeze({ x: ROP2_TITLE_LCD.CX - 7, dy: 6, mode: 'center', selected: '#fdff9a', plain: '#565656' }),
  price: Object.freeze({ x: ROP2_TITLE_LCD.CX + 0x2d, dy: 6, mode: 'center', selected: '#ffffff', plain: '#565656', owned: '#7b986b' }),
  dsc: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.H - 0x3b, w: ROP2_TITLE_LCD.W, h: 0x3b, textX: 10, textY: ROP2_TITLE_LCD.H - 0x32 }),
});

/**
 * @param {TitleLcd} lcd
 * @returns {any}
 */
export function rop2CashShopGeom(lcd = ROP2_TITLE_LCD) {
  const { W, H, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_CASH_SHOP,
    rows: Object.freeze({ x: CX - 0x47, y: CY - 0x33, w: 0x8e, h: 0x16, step: 0x1c, alphaPct: 0x46 }),
    icon: Object.freeze({ ...ROP2_CASH_SHOP.icon, x: CX - 0x34 }),
    name: Object.freeze({ ...ROP2_CASH_SHOP.name, x: CX - 7 }),
    price: Object.freeze({ ...ROP2_CASH_SHOP.price, x: CX + 0x2d }),
    dsc: Object.freeze({ x: 0, y: H - 0x3b, w: W, h: 0x3b, textX: 10, textY: H - 0x32 }),
  });
}

/** Title quit popup (QuitApp_Render 0x636c0): drawBack + drawSubMenuTitle
 *  (subtitle byte is -1 on the menu, so NO strip) -> drawPopupFrame_XYWH(0,
 *  CY-0x1b=173, W, 0x38=56, style 1, alpha 0x50) 0x63710 -> Text(4,0x25)=
 *  T_MAINM[37] white H1 centred (CX, CY-0xb=189, strWidth 1000) 0x6374c ->
 *  sel-rects (CX-0x2f=73 / CX+0x2f=167, CY+0x33=251, 66, 16, 0x11) selected =
 *  _isQuitGame / 1-_isQuitGame 0x6378c/0x637c8 -> labels Text(0,0)/Text(0,1)
 *  at (73/167, CY+0x36=254) white vs 0x5c6050 (literal 0x63898) 0x63820/
 *  0x63864 -> drawCancel. Touch (0x63138, selectClear first, NO subtitle
 *  band): (CX-0x50=40, 251, 66, 16) / (CX+0xe=134, 251, 66, 16), two-tap on
 *  _isQuitGame (0 = cursor on 아니오, default via OnMsgOpen 0x63350).
 *  NOTE: ROP2_QUIT_CONFIRM.buttons (secondary.js) carries 91/149 — that is a
 *  0x2f-read-as-29 misdecode; BOTH QuitGame_Render 0x4849c/0x484d8 and
 *  QuitApp_Render 0x63760/0x6379c use CX∓0x2f = 73/167, and the zones match
 *  the drawn rects exactly. This const pins the true words (sibling-owned
 *  model flagged in .analysis/rop2/title-rows-wiring.md, not touched). */
export const ROP2_QUIT_APP = Object.freeze({
  subTitle: null,
  band: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY - 0x1b, w: ROP2_TITLE_LCD.W, h: 0x38, style: 1, alphaPct: 0x50 }),
  msg: Object.freeze({ x: ROP2_TITLE_LCD.CX, y: ROP2_TITLE_LCD.CY - 0x0b, color: '#ffffff', mode: 'center', lineHeight: TITLE_ROW_LINE_STEP }),
  rows: Object.freeze({ y: ROP2_TITLE_LCD.CY + 0x33, h: 0x10, w: 0x42, x0: ROP2_TITLE_LCD.CX - 0x2f, x1: ROP2_TITLE_LCD.CX + 0x2f, anchor: 0x11 }),
  labels: Object.freeze({ y: ROP2_TITLE_LCD.CY + 0x36, colorSelected: '#ffffff', colorUnselected: '#5c6050', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
  zones: Object.freeze({
    yes: Object.freeze({ x: ROP2_TITLE_LCD.CX - 0x50, y: ROP2_TITLE_LCD.CY + 0x33, w: 0x42, h: 0x10 }),
    no: Object.freeze({ x: ROP2_TITLE_LCD.CX + 0x0e, y: ROP2_TITLE_LCD.CY + 0x33, w: 0x42, h: 0x10 }),
  }),
  bodyBank: 't/T_MAINM',
  bodyId: 37,
});

/** ROP2_QUIT_APP re-derived from the LIVE _lcdG quad (band 0x63710, msg
 *  0x6374c, rows/labels 0x63760-0x63864, zones 0x63138). */
/**
 * @param {TitleLcd} lcd
 * @returns {any}
 */
export function rop2QuitAppGeom(lcd = ROP2_TITLE_LCD) {
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_QUIT_APP,
    band: Object.freeze({ x: 0, y: CY - 0x1b, w: W, h: 0x38, style: 1, alphaPct: 0x50 }),
    msg: Object.freeze({ x: CX, y: CY - 0x0b, color: '#ffffff', mode: 'center', lineHeight: ROP2_POPUP_LINE_PITCH }),
    rows: Object.freeze({ y: CY + 0x33, h: 0x10, w: 0x42, x0: CX - 0x2f, x1: CX + 0x2f, anchor: 0x11 }),
    labels: Object.freeze({ y: CY + 0x36, colorSelected: '#ffffff', colorUnselected: '#5c6050', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
    zones: Object.freeze({
      yes: Object.freeze({ x: CX - 0x50, y: CY + 0x33, w: 0x42, h: 0x10 }),
      no: Object.freeze({ x: CX + 0x0e, y: CY + 0x33, w: 0x42, h: 0x10 }),
    }),
  });
}

/** Title-help page-touch zones (MenuFrame_touchPageText 0x61e60 over the
 *  initPageText 0x61f94 struct HelpMenu_setText 0x45f28 installs, scroll
 *  triple (222, 222, 80)):
 *  body box (24, 212, 190, 62) -> next page (0x38); up arrow ([0x28]-4,
 *  [0x2a]-9 = 218, 213, 10, 20) -> prev page (0x32); down arrow (218,
 *  [0x2c]+[0x2a]-11 = 80+222-11 = 291, 10, 20) -> next page. Checked
 *  body -> up -> down, AFTER selectClear, BEFORE selectSubTitle
 *  (0x45fc4 order). */
export const ROP2_TITLE_HELP_TOUCH = Object.freeze({
  // ORIGINAL-BUG P2-S08-R2-05: body hit box is 62px tall while drawPageText paints six
  // 16px lines (the sixth at y 292..302), so the visible last line is not tappable.
  body: Object.freeze({ x: 24, y: 212, w: 190, h: 62 }),
  up: Object.freeze({ x: 218, y: 213, w: 10, h: 20 }),
  down: Object.freeze({ x: 218, y: 291, w: 10, h: 20 }),
});

/**
 * @param {TitleLcd} lcd
 * @returns {any}
 */
export function rop2TitleHelpTouchGeom(lcd = ROP2_TITLE_LCD) {
  if (lcd === ROP2_TITLE_LCD) return ROP2_TITLE_HELP_TOUCH;
  const { CX, CY } = lcd;
  return Object.freeze({
    body: Object.freeze({ x: CX - 0x60, y: CY + 0x0c, w: 190, h: 62 }),
    up: Object.freeze({ x: CX + 0x62, y: CY + 0x0d, w: 10, h: 20 }),
    down: Object.freeze({ x: CX + 0x62, y: CY + 0x5b, w: 10, h: 20 }),
  });
}

/** Net-popup hit test: 'yes' | 'no' | -1 (QuitApp/NetMenu two-tap shape —
 *  the cursor byte lives in the host, like the confirm cursor). */
/**
 * @param {number} x
 * @param {number} y
 * @param {TitleLcdWords} opts
 * @returns {(string|number)}
 */
export function netPopupZoneAt(x, y, opts = {}) {
  const { lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const g = lcd === ROP2_TITLE_LCD ? ROP2_NET_POPUP : rop2NetPopupGeom(lcd);
  if (pointInZoneRoP2(x, y, g.zones.yes)) return 'yes';
  if (pointInZoneRoP2(x, y, g.zones.no)) return 'no';
  return -1;
}

/** Cash-offline hit test: 'yes' | 'no' | -1. The ROP2-B20 correction
 *  applies only to the confirm/offline screens (states 33/34/35, the
 *  caller's current `screen`): their drawn rows span rows.y..rows.y+rows.h-1
 *  inclusive, so the patched zone keeps the native x bounds, starts at
 *  rows.y, and uses h-1 so its inclusive far edge ends on the last drawn
 *  row. Detail states 31/32 draw from y=311 and keep the native
 *  zone unshifted; callers pass the current screen so the shared host
 *  zone stays exact per screen. */
/**
 * @param {number} x
 * @param {number} y
 * @param {{ lcdW?: number, lcdH?: number, policy?: any, screen?: string }} opts
 * @returns {(string|number)}
 */
export function cashOfflineZoneAt(x, y, opts = {}) {
  const { lcdW, lcdH, policy, screen } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const g = lcd === ROP2_TITLE_LCD ? ROP2_CASH_OFFLINE : rop2CashOfflineGeom(lcd);
  const nativeHit = pointInZoneRoP2(x, y, g.zones.yes) ? 'yes' : (pointInZoneRoP2(x, y, g.zones.no) ? 'no' : -1);
  const patchedYes = { ...g.zones.yes, y: g.rows.y, h: g.rows.h - 1 };
  const patchedNo = { ...g.zones.no, y: g.rows.y, h: g.rows.h - 1 };
  const patchedHit = pointInZoneRoP2(x, y, patchedYes) ? 'yes' : (pointInZoneRoP2(x, y, patchedNo) ? 'no' : -1);
  if (screen !== 'detail' && nativeHit !== patchedHit
    && applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B20', 'NetMenu_checkTouchPoint:cash-offline-y312', { y, nativeHit, patchedHit, screen: screen ?? null })) {
    return patchedHit;
  }
  return nativeHit;
}

/** State-30 item row hit test (NetMenu_checkTouchPoint 0x6a778): two
 *  142x22 rows at (CX-71,CY-51+28*i). */
/**
 * @param {number} x
 * @param {number} y
 * @param {any} lcd
 * @returns {number}
 */
export function cashShopRowAt(x, y, lcd = ROP2_TITLE_LCD) {
  const g = rop2CashShopGeom(resolveTitleLcd(lcd));
  for (let i = 0; i < g.count; i += 1) {
    if (pointInZoneRoP2(x, y, { x: g.rows.x, y: g.rows.y + g.rows.step * i, w: g.rows.w, h: g.rows.h })) return i;
  }
  return -1;
}

/** Title-help page-touch hit test: 'body' | 'up' | 'down' | -1 (native
 *  check order body -> up -> down). */
/**
 * @param {number} x
 * @param {number} y
 * @param {TitleLcdPolicyWords} opts
 * @returns {(string|number)}
 */
export function titleHelpPageAt(x, y, opts = {}) {
  const { lcdW, lcdH, policy } = opts;
  const t = rop2TitleHelpTouchGeom(resolveTitleLcd(null, lcdW, lcdH));
  if (pointInZoneRoP2(x, y, t.body)) return 'body';
  if (pointInZoneRoP2(x, y, { ...t.body, h: 90 })
    && applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B20', 'HelpMenu_setText:body-hit-height-90', { x, y })) {
    return 'body';
  }
  if (pointInZoneRoP2(x, y, t.up)) return 'up';
  if (pointInZoneRoP2(x, y, t.down)) return 'down';
  return -1;
}

/**
 * @param {any} opts
 * @returns {any[]}
 */
function rowPairOps(opts) {
  const { rows, labels, selIsYes, yesText, noText, notes, bankName } = opts;
  const pair = [
    { x: rows.x0, text: yesText, selected: selIsYes },
    { x: rows.x1, text: noText, selected: !selIsYes },
  ];
  /** @type {any[]} */ const draws = pair.map(({ x, selected }) => ({
    kind: 'sel-rect', x, y: rows.y, w: rows.w, h: rows.h, anchor: rows.anchor, selected,
  }));
  pair.forEach(({ x, text, selected }, i) => {
    if (String(text ?? '').length === 0) {
      notes.push(`text-missing:${bankName}#${labels.ids[i]} (yes/no row label)`);
      return;
    }
    draws.push({
      kind: 'text', x, y: labels.y, text: String(text),
      color: selected ? labels.colorSelected : labels.colorUnselected, mode: labels.mode,
    });
  });
  return draws;
}

const POPUP_COLOR_ESCAPE = new Map(Object.entries(ROPE2_COLOR).map(([esc, col]) => [col, esc]));

/**
 * @param {ReadonlyArray<any>} items
 * @param {string} defaultColor
 * @returns {string}
 */
function formatPopupLineWithColors(items, defaultColor = '#ffffff') {
  let str = '';
  let curColor = defaultColor;
  for (const it of items) {
    const itemColor = it.color ?? defaultColor;
    if (itemColor !== curColor) {
      const escapeChar = POPUP_COLOR_ESCAPE.get(itemColor);
      if (escapeChar) {
        str += escapeChar;
        curColor = itemColor;
      }
    }
    str += it.char ?? '';
  }
  return str;
}

/**
 * @param {any} msg
 * @param {string} bodyText
 * @param {string} bodyName
 * @param {string[]} notes
 * @returns {any[]}
 */
function popupBodyOps(msg, bodyText, bodyName, notes) {
  const width = msg.strWidth ?? 200;
  const defaultColor = msg.color ?? '#ffffff';
  const laid = layoutRoP2Text(String(bodyText), { width, maxLines: 99, lineHeight: msg.lineHeight ?? 16, defaultColor });
  const lines = (laid?.pages?.[0]?.lines ?? []).map((l) => formatPopupLineWithColors(l.items, defaultColor));
  if (lines.length === 0) notes.push(`text-missing:${bodyName} (popup body)`);
  return lines.map((text, i) => ({
    kind: 'text', x: msg.x, y: msg.y + i * (msg.lineHeight ?? 16), text, color: msg.color, mode: msg.mode,
  }));
}

/** NetMenu consent/failure frame. `netState` 0/1 (60 renders as 0's msg row);
 *  `askConn` = _isAskConn cursor byte (0 cursor on 아니오, 1 on 예);
 *  `bodyText` = raw T_MAINM string; `labels` = [yes, no] strings. */
/**
 * @param {{ netState?: number, askConn?: number, bodyText?: string, labels?: any, subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2NetPopupDraw(opts = {}) {
  const { netState = 0, askConn = 0, bodyText = '', labels = null, subCell = 0, lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = lcd === ROP2_TITLE_LCD ? ROP2_NET_POPUP : rop2NetPopupGeom(lcd);
  requirePlan(netState === 0 || netState === 1 || netState === 60, `net popup state ${netState}`);
  requirePlan(askConn === 0 || askConn === 1, `net popup cursor ${askConn}`);
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }];
  draws.push(subTitleOp(p.subTitle, subCell, lcd));
  draws.push({ kind: 'popup-frame', ...p.band });
  const msg = { ...p.msg, y: netState === 1 ? p.msg.y1 : p.msg.y0 };
  const bodyId = netState === 1 ? p.bodyIds.failed : (netState === 60 ? p.bodyIds.limit : p.bodyIds.consent);
  draws.push(...popupBodyOps(msg, bodyText, `${p.bodyBank}#${bodyId}`, notes));
  const [yesText, noText] = Array.isArray(labels) ? labels : [];
  draws.push(...rowPairOps({ rows: p.rows, labels: p.labels, selIsYes: askConn === 1, yesText, noText, notes, bankName: p.labels.bank }));
  return { kind: 'rop2-net-popup', netState, askConn, draws, notes };
}

/** Native ownership byte for one cash-shop row (drawCash 0x6b370). */
/**
 * @param {any[]} own
 * @param {number} i
 * @returns {boolean}
 */
function cashShopOwnedRow(own, i) {
  return own[i] === true || own[i] === 1;
}

/** Price/owned-label text op for one cash-shop row, or its missing note. */
/**
 * @param {any} ctx
 * @returns {void}
 */
function appendCashShopPriceOp(ctx) {
  const { draws, notes, p, y, selected, ownedRow, price, ownedLabel } = ctx;
  const priceText = ownedRow ? String(ownedLabel ?? '') : String(price ?? '');
  if (priceText.length === 0) {
    notes.push(`text-missing:t/T_CASH#${ownedRow ? 3 : 2} (cash price/owned)`);
    return;
  }
  // NetMenu_drawCash @0x6b448-0x6b4ac: an owned row's T_CASH[3] 보유
  // uses HF_SetColor(0x7b986b); unowned uses selected white / plain #565656.
  const priceColor = ownedRow
    ? (p.price.owned ?? '#7b986b')
    : (selected ? p.price.selected : p.price.plain);
  draws.push({ kind: 'text', x: p.price.x, y: y + p.price.dy, text: priceText, color: priceColor, mode: p.price.mode });
}

/** All ops for one cash-shop row (alpha-rect + icon + name + price). */
/**
 * @param {any} ctx
 * @returns {void}
 */
function appendCashShopRow(ctx) {
  const { draws, notes, p, i, sel, names, own, price, ownedLabel } = ctx;
  const selected = i === sel;
  const ownedRow = cashShopOwnedRow(own, i);
  const y = p.rows.y + p.rows.step * i;
  draws.push({
    kind: 'alpha-rect', x: p.rows.x, y, w: p.rows.w, h: p.rows.h,
    alphaPct: p.rows.alphaPct, rgb: selected ? '#7a7d6d' : (ownedRow ? '#333333' : '#383c32'),
  });
  draws.push({ kind: 'image', bank: p.icon.bank, child: p.icon.child0 + i, x: p.icon.x, y: y + p.icon.dy, anchor: p.icon.anchor, alpha: 0xff });
  if (String(names[i] ?? '').length > 0) {
    draws.push({ kind: 'text', x: p.name.x, y: y + p.name.dy, text: String(names[i]), color: selected ? p.name.selected : p.name.plain, mode: p.name.mode });
  } else notes.push(`text-missing:t/T_CASH#${i} (cash item)`);
  appendCashShopPriceOp({ draws, notes, p, y, selected, ownedRow, price, ownedLabel });
}

/** The cash-shop description box for the selected row; suppressed when sel < 0. */
/**
 * @param {any} ctx
 * @returns {void}
 */
function appendCashShopDescription(ctx) {
  const { draws, notes, p, sel, dsc } = ctx;
  if (sel < 0) return;
  draws.push({ kind: 'dsc-box', x: p.dsc.x, y: p.dsc.y, w: p.dsc.w, h: p.dsc.h });
  const body = String(dsc[sel] ?? '');
  if (body.length === 0) {
    notes.push(`text-missing:t/T_CASH#${4 + sel} (cash description)`);
    return;
  }
  body.split(';').forEach((text, i) => {
    if (text.length > 0) draws.push({ kind: 'text', x: p.dsc.textX, y: p.dsc.textY + i * TITLE_ROW_LINE_STEP, text, color: '#ffffff', mode: 'left' });
  });
}

/** Cash shop (NetMenu state 30).  `labels` are T_CASH[0..1], `price` is
 * T_CASH[2], and descriptions are T_CASH[4..5]. `owned` is the per-row
 * native ownership byte (drawCash 0x6b370 reads it; zero branches to
 * 0x6b984): an owned unselected row fills #333333 (0x6b9c8), a
 * clear-owned (unowned) one #383c32 (0x6b9dc); selected is #7a7d6d
 * (0x6b9d4) either way. An owned row prints T_CASH[3] (보유) in place of
 * the price (0x6b454..0x6b468); `sel === -1` is the native both-owned state
 * (NetMenu_OnStateMsgOpen 0x6c9c8..0x6c9f4 stores -1): no row is selected
 * and the description box is suppressed (0x6b8e4..0x6b908). */
/**
 * @param {{ sel?: number, labels?: any, price?: string, ownedLabel?: string, descriptions?: any, owned?: any, subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2CashShopDraw(opts = {}) {
  const { sel = 0, labels = null, price = '', ownedLabel = '', descriptions = null, owned = null, subCell = 0, lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = lcd === ROP2_TITLE_LCD ? ROP2_CASH_SHOP : rop2CashShopGeom(lcd);
  requirePlan(Number.isInteger(sel) && sel >= -1 && sel < p.count, `cash shop cursor ${sel}`);
  const names = Array.isArray(labels) ? labels : [];
  const dsc = Array.isArray(descriptions) ? descriptions : [];
  const own = Array.isArray(owned) ? owned : [];
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }, subTitleOp(p.subTitle, subCell, lcd)];
  for (let i = 0; i < p.count; i += 1) {
    appendCashShopRow({ draws, notes, p, i, sel, names, own, price, ownedLabel });
  }
  appendCashShopDescription({ draws, notes, p, sel, dsc });
  return { kind: 'rop2-cash-shop', cashState: 30, sel, owned: [cashShopOwnedRow(own, 0), cashShopOwnedRow(own, 1)], draws, notes };
}

/** Cash-shop offline frame (NetMenu state 35). `cashBuy` = _isCashBuy cursor
 *  byte (native always arrives 1 — the attempt needed 예; 0 cursor on 아니오);
 *  `bodyText` = raw T_CASH[11] string; `labels` = [yes, no] strings. */
/**
 * @param {{ cashBuy?: number, bodyText?: string, labels?: any, subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2CashOfflineDraw(opts = {}) {
  const { cashBuy = 1, bodyText = '', labels = null, subCell = 0, lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = lcd === ROP2_TITLE_LCD ? ROP2_CASH_OFFLINE : rop2CashOfflineGeom(lcd);
  requirePlan(cashBuy === 0 || cashBuy === 1, `cash offline cursor ${cashBuy}`);
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }, subTitleOp(p.subTitle, subCell, lcd)];
  draws.push({ kind: 'popup-frame', ...p.band });
  draws.push(...popupBodyOps(p.msg, bodyText, `${p.bodyBank}#${p.bodyId}`, notes));
  const [yesText, noText] = Array.isArray(labels) ? labels : [];
  draws.push(...rowPairOps({ rows: p.rows, labels: p.labels, selIsYes: cashBuy === 1, yesText, noText, notes, bankName: p.labels.bank }));
  return { kind: 'rop2-cash-offline', cashBuy, draws, notes };
}

/** NetMenu_buySuc 0x6ab28 success screens (states 37/38, drawCash
 *  0x6b1a4): frame (0,CY-0x27=161,W,0x31=49) style 1 alpha 0x50; the bought
 *  item icon ItemData_DrawItemIcon(130+item) centred at (CX-0x35=67,
 *  161+0x15=182); its T_CASH[0/1] name centred at (CX+0xa=130, 172); the
 *  T_CASH[9] line at (130,188); a black 80% band (0,CY+0x6d=309,W,0x1c=28);
 *  and T_CASH[10] centred at (CX,318). No cancel band (the 0x6b304 tail
 *  returns without drawCancel). */
export const ROP2_CASH_SUCCESS = Object.freeze({
  subTitle: 10,
  band: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY - 0x27, w: ROP2_TITLE_LCD.W, h: 0x31, style: 1, alphaPct: 0x50 }),
  icon: Object.freeze({ bank: 'I', base: 130, x: ROP2_TITLE_LCD.CX - 0x35, y: ROP2_TITLE_LCD.CY - 0x27 + 0x15, anchor: 0x12 }),
  name: Object.freeze({ x: ROP2_TITLE_LCD.CX + 0xa, y: ROP2_TITLE_LCD.CY - 0x27 + 0xb, color: '#e8ad4a', mode: 'center' }),
  line: Object.freeze({ x: ROP2_TITLE_LCD.CX + 0xa, y: ROP2_TITLE_LCD.CY - 0x27 + 0x1b, color: '#ffffff', mode: 'center' }),
  noticeBand: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY + 0x6d, w: ROP2_TITLE_LCD.W, h: 0x1c, alphaPct: 0x50, rgb: '#000000' }),
  note: Object.freeze({ x: ROP2_TITLE_LCD.CX, y: ROP2_TITLE_LCD.CY + 0x76, color: '#ffffff', mode: 'center' }),
});

/**
 * @param {any} lcd
 * @returns {any}
 */
function rop2CashSuccessGeom(lcd = ROP2_TITLE_LCD) {
  if (lcd === ROP2_TITLE_LCD) return ROP2_CASH_SUCCESS;
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_CASH_SUCCESS,
    band: Object.freeze({ ...ROP2_CASH_SUCCESS.band, y: CY - 0x27, w: W }),
    icon: Object.freeze({ ...ROP2_CASH_SUCCESS.icon, x: CX - 0x35, y: CY - 0x27 + 0x15 }),
    name: Object.freeze({ ...ROP2_CASH_SUCCESS.name, x: CX + 0x0a, y: CY - 0x27 + 0x0b }),
    line: Object.freeze({ ...ROP2_CASH_SUCCESS.line, x: CX + 0x0a, y: CY - 0x27 + 0x1b }),
    noticeBand: Object.freeze({ ...ROP2_CASH_SUCCESS.noticeBand, y: CY + 0x6d, w: W }),
    note: Object.freeze({ ...ROP2_CASH_SUCCESS.note, x: CX, y: CY + 0x76 }),
  });
}

/**
 * @param {{ item?: number, name?: string, lineText?: string, noteText?: string, subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2CashSuccessDraw(opts = {}) {
  const { item = 0, name = '', lineText = '', noteText = '', subCell = 0, lcdW, lcdH } = opts;
  requirePlan(item === 0 || item === 1, `cash success item ${item}`);
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = rop2CashSuccessGeom(lcd);
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }, subTitleOp(p.subTitle, subCell, lcd)];
  draws.push({ kind: 'popup-frame', ...p.band });
  draws.push({ kind: 'image', bank: p.icon.bank, child: p.icon.base + item, x: p.icon.x, y: p.icon.y, anchor: p.icon.anchor });
  if (String(name).length > 0) draws.push({ kind: 'text', ...p.name, text: String(name) });
  else notes.push(`text-missing:t/T_CASH#${item} (bought key name)`);
  if (String(lineText).length > 0) draws.push({ kind: 'text', ...p.line, text: String(lineText) });
  else notes.push('text-missing:t/T_CASH#9 (owned line)');
  draws.push({ kind: 'alpha-rect', ...p.noticeBand });
  if (String(noteText).length > 0) draws.push({ kind: 'text', ...p.note, text: String(noteText) });
  else notes.push('text-missing:t/T_CASH#10 (success note)');
  return { kind: 'rop2-cash-success', cashState: 37 + item, item, draws, notes };
}

/** Cash purchase detail (NetMenu states 31/32, drawCash 0x6b4fc): the
 *  selected-row header redrawn 5px up — FillRectAlphaRGB
 *  (CX-0x47=49, CY-0x38=144, 0x8e=142, 0x16=22, 0x46, #7a7d6d 0x6b9d4),
 *  the item icon (ItemData_DrawItemIcon 0x56794 at CX-0x34=68, 144+11),
 *  the name Text(7,item) #fdff9a centred at CX-7=113, the price Text(7,2)
 *  white centred at CX+0x2d=165 (both y 144+6=150) — then drawTwoSel with
 *  msg T_CASH[6], 예/아니오, msgY CY-3=197, frame (0, CY-0x13=181, W,
 *  0x6c=108), and the state-30 subtitle 10 (drawCash 0x6b164). `item` is
 *  the chosen shop row (state 31+item). */
export const ROP2_CASH_DETAIL = Object.freeze({
  subTitle: 10,
  headBox: Object.freeze({ x: 49, y: 144, w: 142, h: 22, alphaPct: 0x46, rgb: '#7a7d6d' }),
  icon: Object.freeze({ bank: 'I', base: 130, x: 68, y: 155 }),
  name: Object.freeze({ x: 113, y: 150, color: '#fdff9a', mode: 'center' }),
  price: Object.freeze({ x: 165, y: 150, color: '#ffffff', mode: 'center' }),
  band: Object.freeze({ x: 0, y: 181, w: 240, h: 108, style: 1, alphaPct: 0x50 }),
  msg: Object.freeze({ x: 20, y: 197, color: '#ffffff', mode: 'left', lineHeight: TITLE_ROW_LINE_STEP }),
  rows: Object.freeze({ x0: 82, x1: 158, y: 311, w: 64, h: 17, anchor: 0x11 }),
  labels: Object.freeze({ y: 314, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
});

/**
 * @param {any} lcd
 * @returns {any}
 */
function rop2CashDetailGeom(lcd = ROP2_TITLE_LCD) {
  if (lcd === ROP2_TITLE_LCD) return ROP2_CASH_DETAIL;
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_CASH_DETAIL,
    headBox: Object.freeze({ ...ROP2_CASH_DETAIL.headBox, x: CX - 0x47, y: CY - 0x38 }),
    icon: Object.freeze({ ...ROP2_CASH_DETAIL.icon, x: CX - 0x34, y: CY - 0x2d }),
    name: Object.freeze({ ...ROP2_CASH_DETAIL.name, x: CX - 7, y: CY - 0x32 }),
    price: Object.freeze({ ...ROP2_CASH_DETAIL.price, x: CX + 0x2d, y: CY - 0x32 }),
    band: Object.freeze({ ...ROP2_CASH_DETAIL.band, y: CY - 0x13, w: W }),
    msg: Object.freeze({ ...ROP2_CASH_DETAIL.msg, y: CY - 3, strWidth: W - 40 }),
    rows: Object.freeze({ ...ROP2_CASH_DETAIL.rows, x0: CX - 0x26, x1: CX + 0x26, y: CY + 0x6f }),
    labels: Object.freeze({ ...ROP2_CASH_DETAIL.labels, y: CY + 0x72 }),
  });
}

/**
 * @param {{ item?: number, name?: string, price?: string, msgText?: string, labels?: any, cashBuy?: number, subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2CashDetailDraw(opts = {}) {
  const { item = 0, name = '', price = '', msgText = '', labels = null, cashBuy = 1, subCell = 0, lcdW, lcdH } = opts;
  requirePlan(item === 0 || item === 1, `cash detail item ${item}`);
  requirePlan(cashBuy === 0 || cashBuy === 1, `cash detail cursor ${cashBuy}`);
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = rop2CashDetailGeom(lcd);
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }, subTitleOp(p.subTitle, subCell, lcd)];
  draws.push({ kind: 'alpha-rect', ...p.headBox });
  // ItemData_DrawItemIcon @0x56794 passes anchor 0x12 to Gbm_DrawGbmImg
  // (@0x567c0..0x567c8): GM_CalcAnchor @0x4ad64 subtracts w>>1/h>>1.
  draws.push({ kind: 'image', bank: p.icon.bank, child: p.icon.base + item, x: p.icon.x, y: p.icon.y, anchor: 0x12 });
  draws.push({ kind: 'text', ...p.name, text: name });
  draws.push({ kind: 'text', ...p.price, text: price });
  draws.push({ kind: 'popup-frame', ...p.band });
  draws.push(...popupBodyOps(p.msg, msgText, 't/T_CASH#6', notes));
  const [yesText, noText] = Array.isArray(labels) ? labels : [];
  draws.push(...rowPairOps({ rows: p.rows, labels: p.labels, selIsYes: cashBuy === 1, yesText, noText, notes, bankName: p.labels.bank }));
  return { kind: 'rop2-cash-detail', cashState: 31 + item, item, cashBuy, draws, notes };
}

/** Cash purchase confirms (NetMenu states 33/34): drawTwoSel over the
 *  state-35 frame (0, CY-0x2c=156, W, 0x7a=122 — the shared tail 0x6b6fc)
 *  with per-state msg rows: 33 = msg T_CASH[7], 확인/취소, msgY CY-0xf=185
 *  (0x6b6f8); 34 = msg T_CASH[8], *확인/취소, msgY CY-9=191 (0x6b780).
 *  Rows/labels/cancel match state 35; subtitle 10 draws (0x6b164). */
export const ROP2_CASH_CONFIRM = Object.freeze({
  subTitle: 10,
  band: Object.freeze({ x: 0, y: 156, w: 240, h: 122, style: 1, alphaPct: 0x50 }),
  msgY: Object.freeze({ 33: 185, 34: 191 }),
  rows: Object.freeze({ x0: 82, x1: 158, y: 312, w: 64, h: 17, anchor: 0x11 }),
  // Same shared drawTwoSel tail as state 35 (@0x6b67c): same rows/labels
  // geometry and colors; only the T_CASH label ids differ per variant
  // (33: 12/13, 34: 28/13 — set by the describe from `variant`).
  labels: Object.freeze({ y: 315, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center', bank: 't/T_CASH' }),
});

/**
 * @param {any} lcd
 * @returns {any}
 */
function rop2CashConfirmGeom(lcd = ROP2_TITLE_LCD) {
  if (lcd === ROP2_TITLE_LCD) return ROP2_CASH_CONFIRM;
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_CASH_CONFIRM,
    band: Object.freeze({ ...ROP2_CASH_CONFIRM.band, y: CY - 0x2c, w: W }),
    msgY: Object.freeze({ 33: CY - 0x0f, 34: CY - 9 }),
    msgStrWidth: W - 40,
    rows: Object.freeze({ ...ROP2_CASH_CONFIRM.rows, x0: CX - 0x26, x1: CX + 0x26, y: CY + 0x70 }),
    labels: Object.freeze({ ...ROP2_CASH_CONFIRM.labels, y: CY + 0x73 }),
  });
}

/**
 * @param {{ variant?: number, msgText?: string, labels?: any, cashBuy?: number, subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2CashConfirmDraw(opts = {}) {
  const { variant = 33, msgText = '', labels = null, cashBuy = 1, subCell = 0, lcdW, lcdH } = opts;
  requirePlan(variant === 33 || variant === 34, `cash confirm state ${variant}`);
  requirePlan(cashBuy === 0 || cashBuy === 1, `cash confirm cursor ${cashBuy}`);
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = rop2CashConfirmGeom(lcd);
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }, subTitleOp(p.subTitle, subCell, lcd)];
  draws.push({ kind: 'popup-frame', ...p.band });
  draws.push(...popupBodyOps({ x: 20, y: p.msgY[variant], color: '#ffffff', mode: 'left', lineHeight: TITLE_ROW_LINE_STEP, strWidth: p.msgStrWidth }, msgText, `t/T_CASH#${variant === 33 ? 7 : 8}`, notes));
  const [yesText, noText] = Array.isArray(labels) ? labels : [];
  const rowLabels = { ...p.labels, ids: variant === 33 ? [12, 13] : [28, 13] };
  draws.push(...rowPairOps({ rows: p.rows, labels: rowLabels, selIsYes: cashBuy === 1, yesText, noText, notes, bankName: p.labels.bank }));
  return { kind: 'rop2-cash-confirm', cashState: variant, cashBuy, draws, notes };
}

/** NetMenu connecting screen (state 2, NetMenu_Render 0x6c2a4): the popup
 *  frame (0, CY-0x3f=137, W, 0x6a=106) style 1 alpha 0x50 (0x6c2bc/
 *  0x6c2cc) plus the SPR_CONN action-0 cell at (CX, CY) anchor 0x12
 *  (SP_drawSprite 0x71fc4; Network_CheckConnTime 0x6978c drives the
 *  async timeout/error path). No subtitle strip on this state; the cancel
 *  corner paints (drawCancel tail 0x6c324). Natively the state-2 touch arm
 *  (0x6a868) runs selectClear only and the key arm (0x6cd78) ignores every
 *  code; owner-approved ROP2-B04 makes that drawn control cancel. `connCell`
 *  cycles 0..3 (SPR_CONN action-0 maxFrame; Render bumps the cell byte every
 *  frame 0x6c31c, drawSprite wraps). */
export const ROP2_NET_CONNECTING = Object.freeze({
  band: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY - 0x3f, w: ROP2_TITLE_LCD.W, h: 106, style: 1, alphaPct: 0x50 }),
  sprite: Object.freeze({ sprite: 'CONN', action: 0, dir: 0, x: ROP2_TITLE_LCD.CX, y: ROP2_TITLE_LCD.CY, flags: 0x12 }),
  cells: 4,
  /** Network_CheckConnTime 0x6978c: elapsed > 60000 ms (0xEA60) selects
   *  Network_Error; MyTimer_setFrameRateNet 0x68b58 makes the network menus
   *  run at 5 fps (200 ms per rendered frame, 0x68af8 1000/FPS). */
  offlineTimeoutMs: 60000,
  frameMs: 200,
  // S23 name for the same 5 fps network frame (MyTimer_setFrameRateNet @0x68b58).
  nativeFrameMs: 200,
});

/** NetMenu Render state 2 (0x6c2a4) — ranking and purchase pending share
 *  this frame: popup (0,CY-0x3f,W,0x6a), SPR_CONN action 0 at (CX,CY)
 *  anchor 0x12, then drawCancel. The cell is drawn before the byte is
 *  advanced (`bl SP_drawSprite` 0x6c318, `add r0,#1` 0x6c31c). */
/**
 * @param {{ connCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2NetConnectingDraw(opts = {}) {
  const { connCell = 0, lcdW, lcdH } = opts;
  requirePlan(Number.isInteger(connCell) && connCell >= 0 && connCell < ROP2_NET_CONNECTING.cells, `conn cell ${connCell}`);
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = ROP2_NET_CONNECTING;
  const band = lcd === ROP2_TITLE_LCD ? p.band : { ...p.band, y: lcd.CY - 0x3f, w: lcd.W };
  const sx = lcd === ROP2_TITLE_LCD ? p.sprite.x : lcd.CX;
  const sy = lcd === ROP2_TITLE_LCD ? p.sprite.y : lcd.CY;
  return {
    kind: 'rop2-net-connecting',
    draws: [
      { kind: 'menu-backdrop' },
      { kind: 'popup-frame', ...band },
      { kind: 'sprite', sprite: p.sprite.sprite, action: p.sprite.action, dir: p.sprite.dir, cell: connCell, x: sx, y: sy, flags: p.sprite.flags },
    ],
    notes: [],
  };
}

/** NetMenu Render state 24 (0x6bcc0) — the SMS upload attempt: the SAME
 *  (0,CY-0x3f,W,0x6a) frame but SPR_CONN centred at (CX,CY-0x0a=190), and NO
 *  drawCancel (0x6bd4c jumps straight to the touch tail). Network_CheckConnTime
 *  is the only way out offline (>60000 ms -> Network_Error state 23). */
export const ROP2_NET_SMS_CONNECTING = Object.freeze({
  band: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY - 0x3f, w: ROP2_TITLE_LCD.W, h: 106, style: 1, alphaPct: 0x50 }),
  sprite: Object.freeze({ sprite: 'CONN', action: 0, dir: 0, x: ROP2_TITLE_LCD.CX, y: ROP2_TITLE_LCD.CY - 10, flags: 0x12 }),
  cells: 4,
});

/**
 * @param {{ connCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2SmsConnectingDraw(opts = {}) {
  const { connCell = 0, lcdW, lcdH } = opts;
  requirePlan(Number.isInteger(connCell) && connCell >= 0 && connCell < ROP2_NET_SMS_CONNECTING.cells, `sms conn cell ${connCell}`);
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = ROP2_NET_SMS_CONNECTING;
  const band = lcd === ROP2_TITLE_LCD ? p.band : { ...p.band, y: lcd.CY - 0x3f, w: lcd.W };
  const sx = lcd === ROP2_TITLE_LCD ? p.sprite.x : lcd.CX;
  const sy = lcd === ROP2_TITLE_LCD ? p.sprite.y : lcd.CY - 10;
  return {
    kind: 'rop2-net-sms-connecting',
    draws: [
      { kind: 'menu-backdrop' },
      { kind: 'popup-frame', ...band },
      { kind: 'sprite', sprite: p.sprite.sprite, action: p.sprite.action, dir: p.sprite.dir, cell: connCell, x: sx, y: sy, flags: p.sprite.flags },
    ],
    notes: [],
  };
}

/** Title quit frame (QuitApp; subTitle null — the subtitle byte is -1 on the
 *  menu so drawSubMenuTitle draws nothing). `quitV` = _isQuitGame cursor byte
 *  (0 cursor on 아니오 = default, 1 on 예); `bodyText` = raw T_MAINM[37];
 *  `labels` = [yes, no] strings. */
/**
 * @param {{ quitV?: number, bodyText?: string, labels?: any, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2QuitAppDraw(opts = {}) {
  const { quitV = 0, bodyText = '', labels = null, lcdW, lcdH } = opts;
  const p = lcdW === undefined && lcdH === undefined
    ? ROP2_QUIT_APP
    : rop2QuitAppGeom(rop2TitleLcd(lcdW ?? ROP2_TITLE_LCD.W, lcdH ?? ROP2_TITLE_LCD.H));
  requirePlan(quitV === 0 || quitV === 1, `quit cursor ${quitV}`);
  /** @type {string[]} */ const notes = [];
  /** @type {any[]} */ const draws = [{ kind: 'menu-backdrop' }];
  draws.push({ kind: 'popup-frame', ...p.band });
  // QuitApp_Render @0x6371c (0x6371c-0x6374c) calls HF_DrawTextAnchorH @0x55f00 once
  // for the entire question at CX=120, Y=189 with anchor 1. Line 0 measures paragraph
  // originX (120 - (w>>1) = 70). Semicolon advances y by 16 and retains paragraph originX.
  const lines = String(bodyText).split(';').filter((s) => s.length > 0);
  if (lines.length === 0) notes.push(`text-missing:${p.bodyBank}#${p.bodyId} (popup body)`);
  const originX = p.msg.x - (rop2HfGetWidth(lines[0] ?? '') >> 1);
  lines.forEach((text, i) => {
    draws.push({
      kind: 'text', x: originX, y: p.msg.y + i * p.msg.lineHeight, text, color: p.msg.color, mode: 'left',
    });
  });
  const [yesText, noText] = Array.isArray(labels) ? labels : [];
  draws.push(...rowPairOps({ rows: p.rows, labels: p.labels, selIsYes: quitV === 1, yesText, noText, notes, bankName: p.labels.bank }));
  return { kind: 'rop2-quit-app', quitV, draws, notes };
}

/* ------------------------------------------------ ResReQ (restart request) */

/** ResReQ — the title-side RESTART REQUEST frame the restart confirm hands to
 *  on 예 (NewGame_selectNewGame 0x753bc: _iSubTitleIndex 4 with
 *  _iNewMenuState != 0 -> `b ResReQ_OnMsgOpen` 0x75468). NOT a network
 *  surface: ResReQ_OnMsgOpen 0x73000 zeroes _iResReQState/_isRestart and
 *  installs Render 0x74a34 / KeyPressed 0x752d4 / checkTouchPoint 0x72b74.
 *  Render (after GameMenu_drawBack 0x74a40 + drawSubMenuTitle 0x74a44 —
 *  the subtitle byte stays 4 from Restart_OnMsgOpen 0x74de8):
 *   state 0: drawPopupFrame_XYWH(0, CY-0x23, W, 0x5a, style 1, alpha 0x50)
 *     0x74ad4; body T_MAINM[7] (Text_getText(4,7) 0x74a90) white
 *     (0x74ad8) centred at (CX, CY-0xa) 0x74a80/0x74b24; sel-rects
 *     (CX-0x2d / CX+0x2d, CY+0x59, 0x42, 0x10, anchor 0x11) selected =
 *     _isRestart / !_isRestart 0x74b38-0x74b9c; labels Text(0,0)/Text(0,1)
 *     at (CX∓0x2d, CY+0x5c) white when their rect is selected, else 0x4c4c4c
 *     (0x74ba4-0x74bb4); GameMenu_drawCancel 0x74c3c.
 *   state 1: the same frame; body T_MAINM[36] (Text_getText(4,0x24)
 *     0x74c84) at (CX, CY+5) 0x74cc4; ONE selected rect (CX, CY+0x59)
 *     0x74d24; label Text(0,16) 'OK' white at (CX, CY+0x5c) 0x74d68 — NO
 *     drawCancel on this arm.
 *  Touch (0x72b74): state 1 -> ANY tap posts -5 (0x72bb8); state 0 ->
 *  selectClear first (0x72b98), then 예 (CX-0x4e, CY+0x59, 0x42, 0x10)
 *  0x72bf0 and 아니오 (CX+0xc, CY+0x59, 0x42, 0x10) 0x72c58, two-tap on
 *  _isRestart (a tap on the far side only moves it). */
export const ROP2_RESREQ = Object.freeze({
  subTitle: 4, // _iSubTitleIndex left at 4 by Restart_OnMsgOpen @0x74de8
  band: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY - 0x23, w: ROP2_TITLE_LCD.W, h: 0x5a, style: 1, alphaPct: 0x50 }),
  msg: Object.freeze({ x: ROP2_TITLE_LCD.CX, y0: ROP2_TITLE_LCD.CY - 0x0a, y1: ROP2_TITLE_LCD.CY + 5, color: '#ffffff', mode: 'center', lineHeight: TITLE_ROW_LINE_STEP }),
  rows: Object.freeze({ y: ROP2_TITLE_LCD.CY + 0x59, h: 0x10, w: 0x42, x0: ROP2_TITLE_LCD.CX - 0x2d, x1: ROP2_TITLE_LCD.CX + 0x2d, anchor: 0x11 }),
  labels: Object.freeze({ y: ROP2_TITLE_LCD.CY + 0x5c, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
  okRow: Object.freeze({ x: ROP2_TITLE_LCD.CX, y: ROP2_TITLE_LCD.CY + 0x59, w: 0x42, h: 0x10, anchor: 0x11 }),
  okLabel: Object.freeze({ bank: 't/T_SYS', id: 16, x: ROP2_TITLE_LCD.CX, y: ROP2_TITLE_LCD.CY + 0x5c, color: '#ffffff', mode: 'center' }),
  zones: Object.freeze({
    yes: Object.freeze({ x: ROP2_TITLE_LCD.CX - 0x4e, y: ROP2_TITLE_LCD.CY + 0x59, w: 0x42, h: 0x10 }),
    no: Object.freeze({ x: ROP2_TITLE_LCD.CX + 0x0c, y: ROP2_TITLE_LCD.CY + 0x59, w: 0x42, h: 0x10 }),
  }),
  bodyBank: 't/T_MAINM',
  bodyIds: Object.freeze({ ask: 7, done: 36 }),
});

/** ROP2_RESREQ re-derived from the LIVE _lcdG quad (0x74a78-0x74d68,
 *  zones 0x72bdc-0x72c58). */
/**
 * @param {any} lcd
 * @returns {any}
 */
export function rop2ResReqGeom(lcd = ROP2_TITLE_LCD) {
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_RESREQ,
    band: Object.freeze({ x: 0, y: CY - 0x23, w: W, h: 0x5a, style: 1, alphaPct: 0x50 }),
    msg: Object.freeze({ ...ROP2_RESREQ.msg, x: CX, y0: CY - 0x0a, y1: CY + 5 }),
    rows: Object.freeze({ ...ROP2_RESREQ.rows, y: CY + 0x59, x0: CX - 0x2d, x1: CX + 0x2d }),
    labels: Object.freeze({ ...ROP2_RESREQ.labels, y: CY + 0x5c }),
    okRow: Object.freeze({ ...ROP2_RESREQ.okRow, x: CX, y: CY + 0x59 }),
    okLabel: Object.freeze({ ...ROP2_RESREQ.okLabel, x: CX, y: CY + 0x5c }),
    zones: Object.freeze({
      yes: Object.freeze({ x: CX - 0x4e, y: CY + 0x59, w: 0x42, h: 0x10 }),
      no: Object.freeze({ x: CX + 0x0c, y: CY + 0x59, w: 0x42, h: 0x10 }),
    }),
  });
}

/** ResReQ state-0 hit test: 'yes' | 'no' | -1 (native scan order 예 then
 *  아니오, 0x72c18 / 0x72c78). */
/**
 * @param {number} x
 * @param {number} y
 * @param {TitleLcdWords} opts
 * @returns {(string|number)}
 */
export function resReqZoneAt(x, y, opts = {}) {
  const { lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const g = lcd === ROP2_TITLE_LCD ? ROP2_RESREQ : rop2ResReqGeom(lcd);
  if (pointInZoneRoP2(x, y, g.zones.yes)) return 'yes';
  if (pointInZoneRoP2(x, y, g.zones.no)) return 'no';
  return -1;
}

/**
 * @param {number} resState
 * @param {any} penColor
 * @param {number} frame
 * @param {string} defaultColor
 * @param {any} policy
 * @returns {string}
 */
function resolveResReqMsgColor(resState, penColor, frame, defaultColor, policy) {
  if (resState !== 1) return defaultColor;
  const inherited = penColor ?? (frame === 0 ? '#4c4c4c' : defaultColor);
  if (inherited !== defaultColor
    && applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B21', 'ResReQ_Render:explicit-white-body-pen', { inherited, frame })) {
    return defaultColor;
  }
  return inherited;
}

/** ResReQ frame. `resState` = _iResReQState (0 ask / 1 done); `isRestart` =
 *  the _isRestart cursor byte (0 = cursor on 아니오, the OnMsgOpen seed);
 *  `bodyText` = raw T_MAINM[7] (state 0) or T_MAINM[36] (state 1);
 *  `labels` = [예, 아니오] (state 0) or ['OK'] (state 1). */
/**
 * @param {{ resState?: number, isRestart?: number, bodyText?: string, labels?: any, subCell?: number, frame?: number, penColor?: string, policy?: any, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2ResReqDraw(opts = {}) {
  const { resState = 0, isRestart = 0, bodyText = '', labels = null, subCell = 0, frame = 0, penColor = undefined, policy = null, lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = lcd === ROP2_TITLE_LCD ? ROP2_RESREQ : rop2ResReqGeom(lcd);
  requirePlan(resState === 0 || resState === 1, `resreq state ${resState}`);
  requirePlan(isRestart === 0 || isRestart === 1, `resreq cursor ${isRestart}`);
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }, subTitleOp(p.subTitle, subCell, lcd)];
  draws.push({ kind: 'popup-frame', ...p.band });
  // ORIGINAL-BUG P2-S15-13: ResReQ_Render 0x74cb4-0x74cf8 draws state-1 body before HF_SetColor inheriting grey #4c4c4c on frame 0
  // ORIGINAL-BUG P2-S08-11: ResReQ completion draws its first frame with the inherited unselected (grey) pen colour (816779519)
  // ORIGINAL-BUG P2-S09-13: ResReQ_Render 0x74cb4-0x74cf8 draws the state-1 body before any HF_SetColor
  const msgColor = resolveResReqMsgColor(resState, penColor, frame, p.msg.color, policy);
  const msg = { ...p.msg, y: resState === 1 ? p.msg.y1 : p.msg.y0, color: msgColor };
  const bodyId = resState === 1 ? p.bodyIds.done : p.bodyIds.ask;
  draws.push(...popupBodyOps(msg, bodyText, `${p.bodyBank}#${bodyId}`, notes));
  const texts = Array.isArray(labels) ? labels : [];
  if (resState === 0) {
    draws.push(...rowPairOps({ rows: p.rows, labels: p.labels, selIsYes: isRestart === 1, yesText: texts[0], noText: texts[1], notes, bankName: p.labels.bank }));
  } else {
    draws.push({ kind: 'sel-rect', x: p.okRow.x, y: p.okRow.y, w: p.okRow.w, h: p.okRow.h, anchor: p.okRow.anchor, selected: true }); // @0x74d24 (r5 = 1)
    if (String(texts[0] ?? '').length > 0) {
      draws.push({ kind: 'text', x: p.okLabel.x, y: p.okLabel.y, text: String(texts[0]), color: p.okLabel.color, mode: p.okLabel.mode });
    } else notes.push(`text-missing:${p.okLabel.bank}#${p.okLabel.id} (OK label)`);
  }
  return { kind: 'rop2-resreq', resState, isRestart, frame, cancel: resState === 0, draws, notes };
}

/** MenuFrame_keyUpDown 0x616e0 -> MenuFrame_shiftRow 0x615d0 over the
 *  one-column _startMenu (setMenu(_startMenu, 4, 1, 4) 0x75184: total 4,
 *  cols 1, maxLine 4), WITHOUT the clamp the notebook helper adds — the
 *  phantom touch cursor 4/5 (0x73ebc) survives the arithmetic exactly as on
 *  the device: UP from 5 lands on 4, DOWN from 4/5 wraps to 1/2. */
/**
 * @param {number} sel
 * @param {string} dir
 * @returns {number}
 */
export function startMenuShiftRow(sel, dir) {
  const total = ROP2_START_MENU.count;
  const maxLine = total; // (total + cols - 1) / cols with cols 1 (@0x615ac)
  if (dir === 'up') {
    if (sel >= 1) return sel - 1; // @0x61600 cur >= [3] -> cur -= [3]
    const wrapped = (maxLine - 1) + sel; // @0x61628 mla
    return wrapped >= total ? total - 1 : wrapped; // @0x61634 cmp [1] / subge
  }
  if (total - 1 > sel) return sel + 1; // @0x61660 ([1]-[3]) > cur -> cur += [3]
  const wrapped = (1 - maxLine) + sel; // @0x61678 mla (1-maxLine)
  return (wrapped & 0x80) !== 0 || wrapped < 0 ? total - 1 : wrapped; // @0x61680 tst #0x80 -> [1]-1
}

/** Title-side HelpMenu frame (HelpMenu_Render 0x485d8 order: drawBack ->
 *  drawSubMenuTitle(2) -> frame (0,145,240,180) -> header T_HELP[0] at
 *  (120,156) -> 8 CMENU tab glyphs (74+12i, 180) -> body page -> drawCancel).
 *  `geom` = the committed ROP2_HELPMENU slices (passed by the host — this
 *  module cannot import secondary.js, it imports this module); `header` =
 *  T_HELP[0]; `lines` = the current page's laid lines. `special` carries
 *  the section-6/7 tables ({ product, version }) the same way: section 7
 *  skips drawPageText for the fixed product table (0x48754 beq) and
 *  section 6 appends the white version label (0x48764 beq). */
/**
 * @param {any} page
 * @param {number} dx
 * @param {number} dy
 * @returns {any}
 */
function shiftHelpProductPage(page, dx, dy) {
  return {
    ...page,
    rect: { ...page.rect, x: page.rect.x + dx, y: page.rect.y + dy },
    lines: page.lines.map((/** @type {any} */ seg) => { const [x1, y1, x2, y2] = seg; return [x1 + dx, y1 + dy, x2 + dx, y2 + dy]; }),
    items: page.items.map((/** @type {any} */ item) => { const [x, y, color, text] = item; return [x + dx, y + dy, color, text]; }),
  };
}

/**
 * @param {any} geom
 * @param {any} special
 * @param {any} lcd
 * @returns {any}
 */
function resolveTitleHelpContext(geom, special, lcd) {
  if (lcd === ROP2_TITLE_LCD) return { g: geom, sp: special };
  const dx = lcd.CX - ROP2_TITLE_LCD.CX;
  const dy = lcd.CY - ROP2_TITLE_LCD.CY;
  const g = {
    ...geom,
    frame: { ...geom.frame, x: 0, y: lcd.CY - 0x37, w: lcd.W },
    header: { ...geom.header, x: lcd.CX, y: lcd.CY - 0x2c },
    tabs: { ...geom.tabs, x0: lcd.CX - 0x2e, y: lcd.CY - 0x14 },
    body: { ...geom.body, x: lcd.CX - 0x60, y: lcd.CY + 0x0c },
    scrollbar: geom.scrollbar ? { ...geom.scrollbar, x: lcd.CX + 0x66, y: lcd.CY + 0x16 } : geom.scrollbar,
  };
  const sp = !special ? special : {
    ...special,
    product: special.product ? {
      ...special.product,
      fill: { ...special.product.fill, x: special.product.fill.x + dx, y: special.product.fill.y + dy },
      page0: shiftHelpProductPage(special.product.page0, dx, dy),
      page1: shiftHelpProductPage(special.product.page1, dx, dy),
    } : special.product,
    version: special.version ? { ...special.version, x: special.version.x + dx, y: special.version.y + dy } : special.version,
  };
  return { g, sp };
}

/**
 * @param {any[]} draws
 * @param {any} sp
 * @param {number} page
 * @returns {void}
 */
function appendHelpSection7Draws(draws, sp, page) {
  requirePlan(sp?.product, 'title help section 7 needs the ROP2_HELP_PRODUCT table');
  // HelpMenu_Render 0x487a4: DM_FillRectRGB is emitted before PageText_CurPage test at 0x487ec
  draws.push({ kind: 'clear', ...sp.product.fill });
  const t = page <= 0 ? sp.product.page0 : sp.product.page1;
  const { x: rx, y: ry, w: rw, h: rh } = t.rect;
  const edges = [[rx, ry, rx + rw - 1, ry], [rx, ry + rh - 1, rx + rw - 1, ry + rh - 1], [rx, ry, rx, ry + rh - 1], [rx + rw - 1, ry, rx + rw - 1, ry + rh - 1]];
  for (const /** @type {any} */ seg of [...edges, ...t.lines]) {
    const [x1, y1, x2, y2] = seg;
    draws.push({ kind: 'line', x1, y1, x2, y2, color: sp.product.fg });
  }
  for (const /** @type {any} */ item of t.items) {
    const [x, y, color, text] = item;
    draws.push({ kind: 'text', x, y, color, text, mode: 'left' });
  }
}

/**
 * @param {any[]} draws
 * @param {any} g
 * @param {any} sp
 * @param {number} section
 * @param {any} lines
 * @param {string[]} notes
 * @returns {void}
 */
function appendHelpBodyDraws(draws, g, sp, section, lines, notes) {
  const bodyLines = Array.isArray(lines) ? lines : [];
  if (!bodyLines.some((s) => String(s ?? '').length > 0)) notes.push(`text-missing:t/T_HELP#${section + 1} (help section body)`);
  // Blank source rows consume their native 16px pitch.  Filtering before the
  // y calculation collapsed the separator after the fourth opening-help row.
  bodyLines.forEach((text, i) => {
    if (String(text ?? '').length === 0) return;
    draws.push({
      kind: 'text', x: g.body.x, y: g.body.y + i * g.body.lineHeight,
      text: String(text), color: '#ffffff', mode: 'left',
    });
  });
  if (section === 6) {
    requirePlan(sp?.version, 'title help section 6 needs the ROP2_HELP_VERSION label');
    draws.push({ kind: 'text', ...sp.version, mode: 'left' });
  }
}

/**
 * @param {{ section?: number, page?: number, maxPage?: number, header?: string, lines?: any, geom?: any, special?: any, subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2TitleHelpDraw(opts = {}) {
  const { section = 0, page = 0, maxPage = 0, header = '', lines = [], geom = null, special = null, subCell = 0, lcdW, lcdH } = opts;
  requirePlan(geom && geom.frame && geom.header && geom.tabs && geom.body, 'title help needs the ROP2_HELPMENU geometry');
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const { g, sp } = resolveTitleHelpContext(geom, special, lcd);
  requirePlan(Number.isInteger(section) && section >= 0 && section < g.sections, `help section ${section}`);
  requirePlan(Number.isInteger(page) && page >= 0, `help page ${page}`);
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }, subTitleOp(g.subTitle, subCell, lcd), { kind: 'popup-frame', ...g.frame }];
  if (String(header ?? '').length === 0) notes.push('text-missing:t/T_HELP#0 (help header)');
  else {
    draws.push({
      kind: 'text', x: g.header.x, y: g.header.y, text: String(header),
      color: g.header.color, mode: g.header.mode,
    });
  }
  for (let i = 0; i < g.sections; i += 1) {
    draws.push({
      kind: 'image', bank: g.tabs.bank, child: i === section ? g.tabs.selectedChild : g.tabs.plainChild,
      x: g.tabs.x0 + g.tabs.step * i, y: g.tabs.y, anchor: g.tabs.anchor, alpha: 0xff,
    });
  }
  if (section === 7) appendHelpSection7Draws(draws, sp, page);
  else appendHelpBodyDraws(draws, g, sp, section, lines, notes);
  if (g.scrollbar && maxPage > 0) draws.push({ kind: 'scrollbar', ...g.scrollbar, page, maxPage });
  return { kind: 'rop2-title-help', section, page, draws, notes };
}
