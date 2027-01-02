// @ts-check
/** Finite native gameplay HUD plan + hit test (pure; no DOM, no canvas).
 *
 * Source evidence (read-only, beside the contracts):
 * - `.analysis/opencode/native-game-menu-entry-hud-contract.md`:
 *   GameFrame_Render 0x3daf0 draws map, GameFrame_drawGameOutUI,
 *   GameFrame_drawGameBotUI, then timer. p/_IMG_G_UI (loadGameEtc
 *   0x5bef0, literal 0x5bf20) children 1..5 plus c/RPT_Touch
 *   (loadCommon 0x5c000, 76x12 strip) are the ONLY art; never
 *   typeset labels with a system font.
 * - `.analysis/opencode/native-hud-owner-contract.md` + all-callers list:
 *   full bottom labels belong to GameFrame_Render only; EventMgr draws
 *   outer through EventMgr_drawMap plus a DIFFERENT right-only
 *   framed-text label; notebook draws outer under black200; minigame
 *   owns its own view after a one-time init outer call.
 * - `menu-c-touch-clip-signature.txt` / softkey disassembly: center
 *   strip source clips + LBack/RBack rounded alpha150 backings with the
 *   native rounding arrays [5,3,2,1,1] (literals 0x6e480/0x6e494).
 * - `menu-c-choice-native-entry-contract.md`: the seven-key table is
 *   GameFrame_checkTouchPoint 0x3c700 only; choice phase9 input stays
 *   with the root choice host (upstream 1/2-only gate).
 *
 * This module owns ONLY data + decisions: geometry constants, the
 * owner/mode plan, the inclusive bottom hit test, and asset-shape
 * validation. Canvas painting lives in `src/render/renderer.js`;
 * pointer dispatch lives in `src/app.js`. Nothing here touches the
 * VM, storage, menus, or controllers.
 */
import { applyAnchor } from '../primitives/anchors.js';
import { getActivePatchPolicy } from '../contracts/patch-policy.js';

export const HUD_LOGICAL_W = 240;
export const HUD_LOGICAL_H = 400;

/** Manifest record holding the six p/_IMG_G_UI raster children. */
export const HUD_UI_RECORD = 'p/_IMG_G_UI';
/** Manifest record holding the single 76x12 c/RPT_Touch icon strip. */
export const HUD_TOUCH_RECORD = 'c/RPT_Touch';

/** p/_IMG_G_UI child indices (manifest order, duplicates preserved). */
export const HUD_CHILD_LEFT_MAP = 1; // 36x9 '*MAP'
export const HUD_CHILD_RIGHT_MENU = 2; // 48x9 'MENU CLR'
export const HUD_CHILD_DECO = 3; // 6x9 top/bottom tick
export const HUD_CHILD_RULE = 4; // 240x10 band rule
export const HUD_CHILD_SKIP = 5; // 39x10 'SKIP'

/** Exact decoded child dimensions (public/assets/manifest.json). */
export const HUD_CHILD_DIMS = Object.freeze([
  { w: 10, h: 12 },
  { w: 36, h: 9 },
  { w: 48, h: 9 },
  { w: 6, h: 9 },
  { w: 240, h: 10 },
  { w: 39, h: 10 },
]);

/** Exact c/RPT_Touch strip dimensions (single 76x12 indexed image). */
export const HUD_TOUCH_DIMS = Object.freeze({ w: 76, h: 12 });

/** Outer bands: black 52px top/bottom (native DM_FillRectRGB). */
export const HUD_OUTER_BANDS = Object.freeze([
  { x: 0, y: 0, w: 240, h: 52 },
  { x: 0, y: 348, w: 240, h: 52 },
]);

/** Gray RGB79 separator lines y25/374, x0..239, height 1. */
export const HUD_OUTER_LINES = Object.freeze([
  { x: 0, y: 25, w: 240, h: 1 },
  { x: 0, y: 374, w: 240, h: 1 },
]);
export const HUD_OUTER_LINE_RGB = 79;

/** Deco ticks: child3 at x 4+15k (k0..15), y28/363, anchor 9. */
export const HUD_DECO_X0 = 4;
export const HUD_DECO_DX = 15;
export const HUD_DECO_COUNT = 16;
export const HUD_DECO_Y = Object.freeze([28, 363]);

/** Band rules: child4 (240x10) at (0,41) and (0,349), anchor 9. */
export const HUD_RULE_POS = Object.freeze([
  { x: 0, y: 41 },
  { x: 0, y: 349 },
]);

/** Corner label anchors (native MI_DrawImage anchors). */
export const HUD_ANCHOR_TOP_LEFT = 9;
export const HUD_ANCHOR_LEFT_BOTTOM = 0x0c; // left edge, bottom edge
export const HUD_ANCHOR_RIGHT_BOTTOM = 0x24; // right edge, bottom edge

/** Full idle bottom corner rasters (anchor points, pre-anchor). */
export const HUD_LEFT_LABEL = Object.freeze({ child: 1, x: 2, y: 398, anchor: 0x0c });
export const HUD_RIGHT_LABEL = Object.freeze({ child: 2, x: 238, y: 398, anchor: 0x24 });
/** Skip-right raster: child5 at (W-2,H-2), anchor 0x24. */
export const HUD_SKIP_LABEL = Object.freeze({ child: 5, x: 238, y: 398, anchor: 0x24 });

/** Center touch strip: five source clips of c/RPT_Touch (W<=240 path). */
export const HUD_CENTER_CLIPS = Object.freeze([
  { sx: 0, w: 9, dx: 73 },
  { sx: 16, w: 10, dx: 94 },
  { sx: 33, w: 10, dx: 115 },
  { sx: 50, w: 8, dx: 137 },
  { sx: 66, w: 10, dx: 157 },
]);
export const HUD_CENTER_CLIP_Y = 398;
export const HUD_CENTER_CLIP_ANCHOR = 0x0c;
export const HUD_CENTER_CLIP_H = 12;

/** Manifest record holding the GameFrame_TimerOn 0x3d144 countdown strip. */
export const TIMER_STRIP_RECORD = 'i/_IMG_TN';
/** Exact decoded i/_IMG_TN strip dimensions (single 107x11 indexed image). */
export const TIMER_STRIP_DIMS = Object.freeze({ w: 107, h: 11 });

/** GameFrame_drawTimer 0x3d240 geometry: eight 9x11 DM_DrawImageClip calls
 *  at y=6, x = W-62 .. (178,187,196,199,208,217,222,231), anchor 9
 *  (top-left), clip w=9 h=strip height. Digit srcX = digit*9; the colon
 *  clip uses srcX 99 (0x3d46c) and the dot srcX 90 (0x3d550). */
export const TIMER_DIGIT_W = 9;
export const TIMER_DIGIT_H = 11;
export const TIMER_Y = 6;
export const TIMER_COLON_SRCX = 99;
export const TIMER_DOT_SRCX = 90;
export const TIMER_CLIP_X = Object.freeze([178, 187, 196, 199, 208, 217, 222, 231]);

/**
 * Pure GameFrame_drawTimer 0x3d240 digit split: remaining ms into
 * minutes/seconds/hundredths (divisors 60000/1000/10 at 0x3d2ac..0x3d384;
 * minutes wrap at the native 3600000 branch), returned as the eight
 * (x, srcX) clip pairs in draw order (minute tens/ones, colon, second
 * tens/ones, dot, hundredth tens/ones). Pure over the input for unit tests
 * and the minigame painter seam.
 *
 * `policy` gates the patched overdue clamp: when disabled the native signed
 * decomposition is returned, leaving negative digit crops for the painter to
 * skip (`srcX < 0`).
 * @param {number} remainingMs
 * @param {any} [policy]
 */
export function timerDigitDraws(remainingMs, policy = null) {
  const effectivePolicy = policy ?? getActivePatchPolicy();
  const raw = Number.isFinite(remainingMs) ? Math.trunc(remainingMs) : 0;
  // Approved ROP1-B26 (S09-V01): the APK decomposes signed overdue time before clamping only the fraction, omitting negative digit crops; the port clamps remainingMs to 0 so the final screen displays 00:00.00.
  if (effectivePolicy.isEnabled('ROP1-B26')) {
    if (raw < 0) {
      effectivePolicy.patchFired({
        id: 'ROP1-B26',
        site: 'nativeHud.timerDigitDraws.overdueClamp',
        detail: { remainingMs: raw },
      });
    }
    return timerCells(Math.max(0, raw));
  }
  return timerCells(raw);
}

/**
 * @param {number} ms
 */
function timerCells(ms) {
  const minutes = Math.trunc((ms % 3600000) / 60000);
  const seconds = Math.trunc((ms % 60000) / 1000);
  const hundredths = Math.trunc(Math.max(0, ms % 1000) / 10);
  const cells = [
    Math.trunc(minutes / 10), minutes % 10, 'colon',
    Math.trunc(seconds / 10), seconds % 10, 'dot',
    Math.floor(hundredths / 10), hundredths % 10,
  ];
  return cells.map((/** @type {any} */ cell, /** @type {number} */ index) => ({
    x: TIMER_CLIP_X[index],
    srcX: cell === 'colon' ? TIMER_COLON_SRCX : cell === 'dot' ? TIMER_DOT_SRCX : (cell * TIMER_DIGIT_W) || 0,
  }));
}

/**
 * Paint the GameFrame_drawTimer 0x3d240 countdown (exported seam: PKG-F
 * calls it for minigames). `strip` is the decoded i/_IMG_TN canvas;
 * remainingMs splits per timerDigitDraws. Drawn after the bottom HUD in
 * the native GameFrame map->outer->bottom->timer order, including while
 * paused (0x3d268..0x3d278 draws the frozen limit-elapsed value, which the
 * caller passes in). Synchronous; no asset loads.
 * @param {any} ctx
 * @param {any} strip
 * @param {number} remainingMs
 * @param {any} [policy]
 */
export function paintTimerReadout(ctx, strip, remainingMs, policy = null) {
  if (!ctx || typeof ctx.drawImage !== 'function') throw new TypeError('hud: timer ctx must be a Canvas2D context');
  if (!strip || strip.width !== TIMER_STRIP_DIMS.w || strip.height !== TIMER_STRIP_DIMS.h) {
    throw new Error(
      `hud: ${TIMER_STRIP_RECORD} is ${strip?.width}x${strip?.height}, need ${TIMER_STRIP_DIMS.w}x${TIMER_STRIP_DIMS.h}`,
    );
  }
  for (const draw of timerDigitDraws(remainingMs, policy)) {
    // internalGrpCopyFrameBuffer 0x5f144..0x5f15c/0x5f1e8: a negative
    // whole-digit source crop has no intersection with the strip.
    if (draw.srcX < 0) continue;
    ctx.drawImage(strip, draw.srcX, 0, TIMER_DIGIT_W, TIMER_DIGIT_H, draw.x, TIMER_Y, TIMER_DIGIT_W, TIMER_DIGIT_H);
  }
}

/** Corner/center backings: black alpha 150, 57px corners + 52px center. */
export const HUD_BACKING_ALPHA = 150 / 255;
export const HUD_CORNER_BACKING_W = 57;
export const HUD_CORNER_BACKING_H = 10;
export const HUD_CORNER_BACKING_Y = 390;
export const HUD_CENTER_BACKING = Object.freeze({ x: 94, y: 390, w: 52, h: 10 });
/** Native per-row shave for the rounded top rows y385..389. */
export const HUD_ROUNDING = Object.freeze([5, 3, 2, 1, 1]);
export const HUD_ROUND_TOP_Y = 385;

/**
 * Rounded-top backing rows for one corner panel. `edge` selects which
 * side the native shave applies to: 'right' (left corner panel: shave
 * the right edge), 'left' (right corner panel: shave the left edge).
 * Returns the five y385..389 rows plus the full y390 rect, in paint
 * order. The center panel does NOT go through here: its exact native
 * bilateral form lives in `centerBackingRows`.
 * @param {any} input
 */
export function backingRows(input) {
  const { x, w, edge } = input;
  if (!Number.isInteger(x) || !Number.isInteger(w) || w <= 0) {
    throw new TypeError('hud: backing x/w must be positive integers');
  }
  if (edge !== 'left' && edge !== 'right') {
    throw new TypeError('hud: backing edge must be left|right');
  }
  const rows = HUD_ROUNDING.map((shave, i) => {
    const width = w - shave;
    const left = edge === 'left' ? x + shave : x;
    return { x: left, y: HUD_ROUND_TOP_Y + i, w: width, h: 1 };
  });
  rows.push({ x, y: HUD_CORNER_BACKING_Y, w, h: HUD_CORNER_BACKING_H });
  return rows;
}

/** Left corner backing: x0..56, shaved at its right edge. */
export function leftBackingRows() {
  return backingRows({ x: 0, w: HUD_CORNER_BACKING_W, edge: 'right' });
}

/** Right corner backing: x183..239, shaved at its left edge (mirror). */
export function rightBackingRows() {
  return backingRows({
    x: HUD_LOGICAL_W - HUD_CORNER_BACKING_W,
    w: HUD_CORNER_BACKING_W,
    edge: 'left',
  });
}

/**
 * Exact native center backing (`GameFrame_drawGameLBack` 0x3cce4..3d08):
 * sb=-2 scales the shave bilaterally, x = 120+shave-26 (= 94+shave),
 * width = 52-2*shave. Rows (99,385,42), (97,386,46), (96,387,48),
 * (95,388,50), (95,389,50), then the full (94,390,52,10) rect.
 */
export function centerBackingRows() {
  const { x, w } = HUD_CENTER_BACKING;
  const rows = HUD_ROUNDING.map((shave, i) => ({
    x: x + shave,
    y: HUD_ROUND_TOP_Y + i,
    w: w - 2 * shave,
    h: 1,
  }));
  rows.push({ x, y: HUD_CORNER_BACKING_Y, w, h: HUD_CORNER_BACKING_H });
  return rows;
}

/**
 * Pack-1 bottom band for GameFrame_checkTouchPoint 0x3c700:
 * declared (H-20, 20) = y 380..399 under strict upper bounds (Approved ROP1-B145).
 */
// Approved ROP1-B145 (S19-01): the APK's MainFrame_isPointInLine 0x4db1c includes y=400 and each zone's x0+len edge; Pack 1 uses strict upper bounds (y380..399, star 0..39, icons 68..87/89..108/110..129/131..150/152..171, CLR 190..239).
export const HUD_TOUCH_Y0 = 380;
export const HUD_TOUCH_Y1 = 399;

/**
 * Ordered Pack-1 x ranges at W240 with their dispatched keys (strict upper
 * bounds x0..x0+len-1 per Approved ROP1-B145). The 110..129 middle test
 * occurs first in source, then the x<=120 left branch or the right branch;
 * ranges are disjoint so the observable mapping equals this table. Semantic owners:
 * '*' minimap, '1' cursor/actor reset, '3' next item cursor,
 * '7' characters, '9' keywords, '0' quick save, CLR notebook.
 */
export const HUD_HIT_RANGES = Object.freeze([
  { x0: 0, x1: 39, key: '*', action: 'minimap' },
  { x0: 68, x1: 87, key: '1', action: 'cursor-reset' },
  { x0: 89, x1: 108, key: '3', action: 'cycle-item' },
  { x0: 110, x1: 129, key: '7', action: 'chars' },
  { x0: 131, x1: 150, key: '9', action: 'keywords' },
  { x0: 152, x1: 171, key: '0', action: 'quicksave' },
  { x0: 190, x1: 239, key: 'CLR', action: 'notebook' },
]);

/**
 * Bottom hit test for the ordinary GameFrame owner ONLY. Returns
 * `{ key, action }` inside a range, `{ consumed: true }` for native
 * gaps (or off-range x) inside the band — consumed touches MUST NOT
 * move/confirm the world cursor or advance a dialogue — or null
 * outside the band. Pack 1 uses strict upper bounds (Approved ROP1-B145);
 * non-Pack-1 shared-host fallback callers preserve the inclusive bounds. Pure.
 */
// Approved ROP1-B145 (S19-01): the APK's GameFrame_checkTouchPoint 0x3c700 accepts start..start+len via MainFrame_isPointInLine 0x4db1c; Pack 1 uses strict upper bounds while keeping Packs 2-6 unchanged.
/** Inclusive-bound ranges for the non-Pack-1 shared-host fallback (disjoint, as in HUD_HIT_RANGES). */
const HUD_HIT_RANGES_INCLUSIVE = Object.freeze([
  { x0: 0, x1: 40, key: '*', action: 'minimap' },
  { x0: 68, x1: 88, key: '1', action: 'cursor-reset' },
  { x0: 89, x1: 109, key: '3', action: 'cycle-item' },
  { x0: 110, x1: 130, key: '7', action: 'chars' },
  { x0: 131, x1: 151, key: '9', action: 'keywords' },
  { x0: 152, x1: 172, key: '0', action: 'quicksave' },
  { x0: 190, x1: 240, key: 'CLR', action: 'notebook' },
]);

/**
 * @param {any} ranges
 * @param {number} x
 * @returns {{key:string,action:string}|null}
 */
function hitFromRanges(ranges, x) {
  for (const range of ranges) {
    if (x >= range.x0 && x <= range.x1) return { key: range.key, action: range.action };
  }
  return null;
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} y0
 * @param {number} y1
 * @param {any} ranges
 * @returns {any}
 */
function hitTestBand(x, y, y0, y1, ranges) {
  if (y < y0 || y > y1) return null;
  return hitFromRanges(ranges, x) ?? { consumed: true };
}

/**
 * @param {number} x
 * @param {number} y
 * @param {any} hud
 * @param {any} [opts]
 * @returns {any}
 */
export function hitTestHudBottom(x, y, hud = ROP1_HUD_DESCRIPTOR, opts = {}) {
  const { packId = 1 } = opts;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (hud.id === 2) return hitTestRoP2IdleBottom(x, y, hud);
  // Native order checked the middle range first, then left/right branches;
  // the ranges are disjoint, so the table lookup is observably identical.
  if (packId !== 1) return hitTestBand(x, y, 380, 400, HUD_HIT_RANGES_INCLUSIVE);
  return hitTestBand(x, y, HUD_TOUCH_Y0, HUD_TOUCH_Y1, HUD_HIT_RANGES);
}

// ===========================================================================
// GAME-PACK 2 (RoP2) softkey/HUD descriptor — disassembly-only provenance.
//
// All values read from libroomofprey2.arm32 (C .dynsym names; GOT base
// 0x8bd58; _lcdG @ 0xa0d08 with W>>1 at +0x48, W at +0x4c, H at +0x4e per
// DM_Initialize 0x37de8: strh [r6,#0x4e]=H, strh [r6,#0x4c]=W,
// strh [r6,#0x48]=W>>1). Screen model: 240x400 logical, same as RoP1.
//
// Art bank: i/IMG_GUI (GameMenu_LoadRes 0x4a17c GM_LoadImage literal
// 0x4a1b4 'i/IMG_GUI' → _cGUIImage @ 0xa1794, GOT slot [0x8bd58+0x514]
// = 0x8c26c). Gbm_DrawGbmImg 0x4a424 signature (bank, idx, x, y,
// [sp]=anchor) — idx bounds-checked against the record count at 0x4a448.
// There is NO RoP2 touch-strip record (no c/RPT_Touch analogue): the
// center icons are i/IMG_GUI CHILDREN 0..4 drawn by
// GameFrame_drawQuickIcon 0x44324 via Gbm_getGbm(_cGUIImage, idx) @ 0x44398.
// i/IMG_G_T belongs to _cGTitleImage (GameFrame_loadTitleImg 0x442fc) and
// is title-banner art used by GameFrame_drawTitle 0x43d44 only; i/IMG_GM_T
// is GameMenu (notebook) art. Neither draws the bottom band.
//
// Bottom band draw (GameFrame_Render 0x45850 → GameFrame_drawGameBotUI
// 0x44bb0 → GameFrame_drawUIBack 0x44424):
//   kind2 (0x4446c..0x444c4, called at (0, H-9) from the drawGameBotUI
//     tail 0x44c0c): DM_FillRectAlphaRGB(display, 0, H-9, w=W, h=9,
//     alpha=0x50, rgb=0x0e110c) @ 0x444a0, then Gbm_DrawGbmImg(bank,
//     idx=0xc, x=W-2, y=H-8, anchor=0x21 right-top) @ 0x444c4 — child 12
//     (36x7) is the right-corner softkey label (MENU during GameFrame
//     idle / EventMgr select popup).
//   kind1 (0x44608, called at ((W>>1)-68, H-28) @ 0x44c08 ONLY while
//     EventMgr_isSelectPopup()==0, 0x44bd8..0x44be0): GameFrame state
//     byte [GameFrame,#6]==2 (GameFrame_InitValue 0x4354c: strb #2,[r0,#6])
//     draws the five quick icons via GameFrame_drawQuickIcon(idx,
//     x+0x1e*k, y, alpha=0x64) @ 0x44624..0x446b8; each icon draws a
//     30x30 rounded (r=4) DM_FillRoundRectRGB backing at (x-7, y-7) with
//     rgb 0xe1000+0x10c=0x0e110c @ 0x44344..0x44384, then the gbm child at
//     (x+2, y+2) @ 0x443f4..0x4440c, alpha 0x64 through DM_change255Alpha
//     0x34b04.
//   Event-framed right label (EventMgr owner): EventMgr_drawTextFrame
//     0x3ca88..0x3cab4 — when the framed text is NOT a select popup:
//     Gbm_DrawGbmImg(bank, idx=0x10, x=W-0x1d, y=H-8, anchor=9) — child
//     16 (28x7) is the SKIP label; when it IS a select popup, 0x3ca38
//     calls GameFrame_drawGameBotUI instead (band fill + child 12 MENU).
//     Same idle(MENU)-vs-event(SKIP) selection rule as RoP1, different
//     children/anchors.
//   Letterbox bars: GameFrame_drawUI 0x42b0c, taken only when [0x4e]>300
//     (0x42b2c): two DM_FillRectRGB 0x32(50)-tall full-width black bars
//     (bottom at y=H-50 @ 0x42b60, top at y=0 @ 0x42b7c). MiniGame_Render
//     0x686f0 and GameFrame_Render 0x4585c are its ONLY callers —
//     EventMgr owners never draw it.
//
// Touch (GameFrame_checkTouchPoint 0x42e5c, dispatched from
// GameFrame_Process 0x45934 while MainFrame_isTouchState):
//   1) GameFrame_selectQuickMenu 0x42cbc FIRST (only while [GameFrame,#6]
//      ==2): five zones of 30x30 with inclusive MainFrame_isPointInZone
//      0x5ba4c semantics, x0=(W>>1)-68-7=45+0x1e*k, y0=(H-28)-7=365 →
//      slot k ∈ [45+30k..75+30k]×[365..395]; dispatched keys '1'(0x31
//      @ 0x42ddc), '3'(0x33 @ 0x42e04), '7'(0x37 @ 0x42e1c), '9'(0x39
//      @ 0x42e2c→0x42e34), '0'(0x30 @ 0x42d9c). A consumed quick-slot tap
//      returns 1 and touches nothing else.
//   2) '*' zone when the _isSituOn byte ([0x8c41c]→0xa16bc; set by
//      GameFrame_setSituDraw 0x43298 from GameData_setEachSituSwitch
//      0x41adc / GameData_checkSituSwOn 0x41b70 per-map situ switch) is
//      NONZERO: x0=0, y0=H-16, w=27, h=16 → [0..27]×[384..400] →
//      KeyPressed(0x2a '*') @ 0x42f3c (KeyProc slot 42 → 0x44f94 →
//      EventMgr_checkAndDoEvent(-1, 11) situ dispatch).
//   3) Right softkey zone: x0=W-0x28=200, y0=H-16=384, w=0x28, h=0x10 →
//      [200..240]×[384..400] → KeyPressed(-16) @ 0x42f48;
//      GameFrame_KeyProc 0x44d3c jump-table slot (key+0x10)=0 → 0x44ec4:
//      TimerPause(1)+PlaytimePause(1), key==-16 → GameMenu_OnMsgOpen(-1)
//      @ 0x45048 (full notebook). NOT-in-zone taps fall through to the
//      world cursor (Cursor_forTouchMoveY 0x315fc / Cursor_forTouchMoveX
//      0x321a4 + -5 OK @ 0x42f6c) — RoP2 has no consuming gaps: the band
//      table returns null outside its zones.
// Event-owner touch (EventMgr_checkTouchPoint 0x39b04 → 0x39b4c →
// MainFrame_checkPointSoftKey 0x5bb2c):
//   right  MainFrame_checkPointSoftKey2 0x5ba88: x0=W-42, y0=H-17, w=40,
//          h=15 → [198..238]×[383..398] → KeyPressed(0x23 '#') @ 0x5bb80
//          (SKIP: EventMgr _bSkipEvent fast-forward — numeric IDENTICAL
//          to RoP1's zones, RoP1 MainFrame_checkPointSoftKey2 0x4db78).
//   left   MainFrame_checkPointSoftKey1 0x5badc: x0=0, y0=H-17, w=40,
//          h=15 → [0..40]×[383..398] → KeyPressed(0x2a '*') @ 0x5bb64.
//   else   KeyPressed(-5) OK tap-advance @ 0x39b74.
// ===========================================================================

/** i/IMG_GUI manifest record holding every RoP2 softkey raster. */
export const ROP2_HUD_UI_RECORD = 'i/IMG_GUI';
/** RoP2 has no separate touch-strip record (quick icons = i/IMG_GUI 0..4). */
export const ROP2_HUD_TOUCH_RECORD = null;

/** Exact decoded i/IMG_GUI child dimensions (public/assets2/manifest.json). */
export const ROP2_HUD_CHILD_DIMS = Object.freeze([
  { w: 11, h: 13 }, // 0  quick icon slot 0 ('1', GameFrame_drawQuickIcon idx 0)
  { w: 12, h: 13 }, // 1  quick icon slot 1 ('3')
  { w: 12, h: 13 }, // 2  quick icon slot 2 ('7')
  { w: 12, h: 13 }, // 3  quick icon slot 3 ('9')
  { w: 12, h: 13 }, // 4  quick icon slot 4 ('0')
  { w: 23, h: 13 }, // 5  situation icon (GameFrame_drawUIBack kind0 idx 5 @ 0x44580)
  { w: 11, h: 13 }, // 6  menu art (not band)
  { w: 11, h: 11 }, // 7  menu art (not band)
  { w: 11, h: 15 }, // 8  menu art (not band)
  { w: 11, h: 13 }, // 9  menu art (not band) — kind 3's `mov ip,#9` @ 0x444e0 is the ANCHOR, not this child
  { w: 11, h: 11 }, // 10 menu art (not band)
  { w: 11, h: 15 }, // 11 actor badge (GameFrame_drawUIBack kind3 `mov r1,#0xb` @ 0x444e4)
  { w: 36, h: 7 },  // 12 right softkey label MENU (kind2 idx 0xc @ 0x444c0)
  { w: 13, h: 7 },  // 13 menu art (not band)
  { w: 5, h: 3 },   // 14 menu art (not band)
  { w: 24, h: 5 },  // 15 menu art (not band)
  { w: 28, h: 7 },  // 16 right softkey label SKIP (drawTextFrame idx 0x10 @ 0x3ca9c)
]);

/** Band fill (GameFrame_drawUIBack kind2 @ 0x444a0): full-width rect at
 *  y=H-9, height 9, alpha 0x50, color 0xe1000+0x10c = RGB(14,17,12) — the
 *  words are LIVE (`ldrsh r3,[r5,#0x4c]` = W @ 0x44484, y = H-9 from
 *  drawGameBotUI's r4 = _lcdG[0x4e]-9 + …); ROP2_HUD_BAND_FILL is the
 *  240x400 REFERENCE instance, live surfaces resolve through
 *  rop2HudBandFill(lcdW, lcdH) (audit hud-band-device-baked — a pin that
 *  bakes y:391/w:240 back re-asserts one device's words as if they were
 *  code). */
export const ROP2_HUD_BAND_FILL = Object.freeze({
  x: 0, y: 391, w: 240, h: 9, alpha: 0x50 / 100, rgb: 'rgb(14,17,12)', rgb256: Object.freeze([14, 17, 12]),
});

/** Right softkey MENU label: child 12, draw (W-2, H-8) anchor 0x21
 *  (right edge, top) → box (202,392)..(238,399). @ 0x444a4..0x444c4 —
 *  x = _lcdG[0x4c]-2 @ 0x444a4/0x444b8, y = (H-9)+1 = H-8 @ 0x444b0; the
 *  reference instance is the 240x400 landing, live via rop2HudMenuLabelAt. */
export const ROP2_HUD_MENU_LABEL = Object.freeze({
  child: 12, x: 238, y: 392, anchor: 0x21,
  at: (/** @type {number} */ lcdW, /** @type {number} */ lcdH) => ({ x: lcdW - 2, y: lcdH - 8 }),
});

/** The LIVE band words (GameFrame_drawUIBack kind2 @ 0x4446c-0x444a0):
 *  fill (0, lcdH-9, lcdW, 9) alpha 0x50 rgb 0x0e110c.
 * @param {number} lcdW
 * @param {number} lcdH
 */
export function rop2HudBandFill(lcdW, lcdH) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH) || lcdW <= 0 || lcdH <= 9) {
    throw new RangeError(`rop2 hud: live integer lcd words required (lcdH>9 for the band), got ${String(lcdW)}x${String(lcdH)} (never bake the display)`);
  }
  return Object.freeze({ x: 0, y: lcdH - 9, w: lcdW, h: 9, alpha: ROP2_HUD_BAND_FILL.alpha, rgb: ROP2_HUD_BAND_FILL.rgb, rgb256: ROP2_HUD_BAND_FILL.rgb256 });
}

/**
 * MENU label position from the live words: (W-2, H-8) anchor 0x21.
 * @param {number} lcdW
 * @param {number} lcdH
 */
export function rop2HudMenuLabelAt(lcdW, lcdH) {
  const band = rop2HudBandFill(lcdW, lcdH);
  return Object.freeze({ child: 12, x: lcdW - 2, y: band.y + 1, anchor: 0x21 });
}
/** Event-framed SKIP label: child 16, drawn at (_lcdG[0x4c]-29,
 *  _lcdG[0x4e]-8) anchor 9 (top-left) — LIVE words, EventMgr_drawTextFrame
 *  at 0x3ca88..0x3cab4. x/y are the 240x400 REFERENCE instance
 *  ((211,392)..(239,399)); painters resolve at(lcdW, lcdH) with the live
 *  canvas words (D4 of sweep-dialogue-select — never bake). */
export const ROP2_HUD_SKIP_LABEL = Object.freeze({
  child: 16, x: 211, y: 392, anchor: 9,
  dxFromRight: -29, dyFromBottom: -8, // @ 0x3ca94 sub #0x1d / @ 0x3ca9c sub #0x8
  at: (/** @type {number} */ lcdW, /** @type {number} */ lcdH) => ({ x: lcdW - 29, y: lcdH - 8 }),
});

/** Quick icon row (GameFrame_drawUIBack kind1 state-2 @ 0x44624..0x446b8 →
 *  GameFrame_drawQuickIcon 0x44324): five children 0..4, x0=CX-68 (live
 *  `ldrh [r5,#0x48]; sub #0x44` @ 0x44be8/0x44bf4 — CX=_lcdG[0x48]=(W>>1) so
 *  52 only on the 240-wide device), pitch 0x1e (`add r4,sl,#0x1e` @ 0x446fc),
 *  y=H-28 (`ldrh [r5,#0x4e]; sub #0x1c` @ 0x44be4/0x44bf0); per-slot 30x30
 *  rounded backing (r=4) at (x-7, y-7) @ 0x44360-0x4436c rgb(14,17,12) and
 *  icon at (x+2, y+2), both alpha 0x64. ROP2_HUD_QUICK_ROW is the 240x400
 *  REFERENCE instance; live surfaces resolve through rop2HudQuickRow
 *  (audit hud-band-device-baked). */
export const ROP2_HUD_QUICK_ROW = Object.freeze({
  childFirst: 0,
  count: 5,
  x0: 52,
  pitch: 0x1e,
  y: 372,
  backing: Object.freeze({ dx: -7, dy: -7, size: 30, radius: 4, alpha: 0x64 / 100, rgb: 'rgb(14,17,12)' }),
  icon: Object.freeze({ dx: 2, dy: 2, alpha: 0x64 / 100 }),
});

/**
 * The LIVE quick-row origin: x0 = (lcdW>>1)-0x44, y = lcdH-0x1c.
 * @param {number} lcdW
 * @param {number} lcdH
 */
export function rop2HudQuickRow(lcdW, lcdH) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH) || lcdW <= 0 || lcdH <= 28) {
    throw new RangeError(`rop2 hud: live integer lcd words required (lcdH>28 for the quick row), got ${String(lcdW)}x${String(lcdH)} (never bake the display)`);
  }
  return Object.freeze({
    ...ROP2_HUD_QUICK_ROW,
    x0: (lcdW >> 1) - 0x44,
    y: lcdH - 0x1c,
  });
}

/** Letterbox bars (GameFrame_drawUI 0x42b34/0x42b64, H>300 only): two full
 *  width black 50px bars at y=0 and y=H-50, drawn AFTER the map and BEFORE
 *  drawGameBotUI in GameFrame_Render 0x45850 — the reference instance is
 *  the 240x400 landing (y 350 = H-50), live via rop2HudLetterboxBands. */
export const ROP2_HUD_LETTERBOX_BANDS = Object.freeze([
  { x: 0, y: 0, w: 240, h: 50 },
  { x: 0, y: 350, w: 240, h: 50 },
]);

/**
 * Letterbox bars from the live words (full-width 50px at y=0 and y=H-50).
 * @param {number} lcdW
 * @param {number} lcdH
 */
export function rop2HudLetterboxBands(lcdW, lcdH) {
  const b1 = rop2HudBandFill(lcdW, lcdH); // validates the words
  if (lcdH <= 50) throw new RangeError(`rop2 hud: live lcdH must exceed 50 for the letterbox bars, got ${String(lcdH)} (never bake the display)`);
  return Object.freeze([
    Object.freeze({ x: 0, y: 0, w: b1.w, h: 50 }),
    Object.freeze({ x: 0, y: lcdH - 50, w: b1.w, h: 50 }),
  ]);
}

/** i/IMG_SPACE — the letterbox edge strip GameFrame_drawUI @ 0x42b0c blits
 *  into BOTH bars of the idle game frame (GameFrame_Render @ 0x4585c; loaded
 *  by GameFrame_loadRes @ 0x44cf0 into _imgSpace). One 240x24 child. The top
 *  copy sits at (CX, 0x32 - h) (`rsb r2,r2,#0x32` @ 0x42bf8 over the stored
 *  height) with effect byte 0x10 (@ 0x42bc8); the bottom copy at (CX, H-0x32)
 *  (@ 0x42c74 [sp,#0x34]) with byte 4 = the vertical mirror (@ 0x42c24); both
 *  anchor 0x11 (@ 0x42b94), mode 5, alpha (-40*_iSpaceFrm - 1) & 0xff
 *  (@ 0x42ba0-0x42bb8 / @ 0x42c14-0x42c2c). */
export const ROP2_HUD_SPACE_STRIP = Object.freeze({
  record: 'i/IMG_SPACE',
  child: 0,
  w: 240,
  h: 24,
  anchor: 0x11,
  barH: 0x32,
  minLcdH: 300, // @ 0x42b2c `cmp r2,#0x12c0000; ble` — drawUI paints nothing at or below 300
  /** Cursor_doingOkKey @ 0x30e28-0x30e34: a hotspot OK that the event
   *  manager accepts stores 4; drawUI decrements it once per drawn frame
   *  (@ 0x42c80-0x42c90, `subgt` while > 0). */
  flashFrames: 4,
});

/** The strip alpha byte from _iSpaceFrm: (-40*frm - 1) & 0xff (mul by
 *  `mvn r2,#0x27` = -40, `sub r3,r3,#1`, `and #0xff`). frm 0 -> 255.
 * @param {any} spaceFrm
 * @returns {number}
 */
export function rop2HudSpaceAlpha255(spaceFrm) {
  const frm = Number.isInteger(spaceFrm) ? spaceFrm & 0xff : 0;
  return ((-40 * frm) - 1) & 0xff;
}

/** The situation indicator (GameFrame_drawGameSituation @ 0x44b58 ->
 *  GameFrame_drawUIBack kind 0 @ 0x4453c): a speech-bubble badge (i/IMG_GUI
 *  child 5) that slides in from the left edge of the bottom band while the
 *  current map's each-situ bit stands, with 0..3 "typing" dots.
 *  State bytes (GameFrame = MainFrame+8): [7] mode 0 hidden / 1 sliding /
 *  2 shown, [8] slide counter, [0x39] dot counter; _isSituOn @ 0xa16bc.
 *   - GameFrame_setSituDraw @ 0x43298(v): _isSituOn = v; v == 0 -> [7]=0,
 *     [8]=9; else [8]=9 only when [7] != 0, then [7]=1. Callers: Map_loadMap
 *     -> checkSituSwOn @ 0x41b70 (the new map's bit), GameData_setSwitchSitu
 *     (op77) -> setEachSituSwitch @ 0x41adc (@ 0x41b3c v 0 / @ 0x41b64 v 1),
 *     GameFrame_SetElementFunc @ 0x4332c (re-entry while _isSituOn -> 1).
 *   - GameFrame_checkSitu @ 0x4356c (every GameFrame_Process frame): [7]==1
 *     -> [8]==0 ? ([7]=2,[0x39]=0) : (--[8]; [8]==0 ? ([7]=2,[0x39]=0) :
 *     [0x39]=0); [7]==2 -> ++[0x39] when (MainFrame counter & 7) == 0.
 *   - draw (only while [7] != 0 @ 0x44b70): x = -3*[8] (@ 0x44b88), y = H-0x10
 *     (@ 0x44b94); FillRectAlphaRGB(x, y+6, 0x1b, 10, (90-10*[8]) & 0xff
 *     PERCENT, 0x121511) @ 0x4457c; child 5 at (x+1, y) anchor 9 @ 0x4459c;
 *     then, when _isSituOn and ([0x39]&3) != 0, ([0x39]&3) 2x2 #626262 dots
 *     at (x+5+3i, y+4) @ 0x445d4-0x44600. */
export const ROP2_HUD_SITU = Object.freeze({
  child: 5,
  slideFrames: 9,
  dy: -0x10,
  back: Object.freeze({ dy: 6, w: 0x1b, h: 10, rgb: 'rgb(18,21,17)' }), // 0x121511
  icon: Object.freeze({ dx: 1, anchor: 9 }),
  dot: Object.freeze({ dx: 5, pitch: 3, dy: 4, size: 2, rgb: '#626262' }),
  dotPeriodMask: 7,
});

export function createRoP2SituState() {
  return { mode: 0, slide: 0, dots: 0, on: 0 };
}

/**
 * GameFrame_setSituDraw @ 0x43298. Mutates and returns `s`.
 * @param {any} s
 * @param {any} v
 * @returns {any}
 */
export function rop2SituSetDraw(s, v) {
  s.on = v !== 0 ? 1 : 0;
  if (v === 0) { s.mode = 0; s.slide = ROP2_HUD_SITU.slideFrames; return s; }
  if (s.mode !== 0) s.slide = ROP2_HUD_SITU.slideFrames;
  s.mode = 1;
  return s;
}

/** GameFrame_checkSitu @ 0x4356c for one GameFrame_Process frame;
 *  `mainCounter` = the MainFrame frame counter AFTER this frame's ++.
 * @param {any} s
 * @param {number} mainCounter
 * @returns {any}
 */
export function rop2SituCheck(s, mainCounter) {
  if (s.mode === 1) {
    if (s.slide === 0) { s.mode = 2; s.dots = 0; return s; }
    s.slide = (s.slide - 1) & 0xff;
    if (s.slide === 0) s.mode = 2;
    s.dots = 0;
  } else if (s.mode === 2 && (mainCounter & ROP2_HUD_SITU.dotPeriodMask) === 0) {
    s.dots = (s.dots + 1) & 0xff;
  }
  return s;
}

/**
 * drawGameSituation as ordered draws on the LIVE words (null = hidden).
 * @param {any} s
 * @param {number} lcdW
 * @param {number} lcdH
 */
export function rop2SituDrawPlan(s, lcdW, lcdH) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH)) {
    throw new RangeError(`rop2 hud: the situ badge needs the LIVE integer lcd words, got ${String(lcdW)}x${String(lcdH)}`);
  }
  if (!s || s.mode === 0) return null;
  const k = ROP2_HUD_SITU;
  const x = (-3 * s.slide) | 0; // rsb r0,r0,#0 of [8]*3 @ 0x44b88-0x44b8c
  const y = lcdH + k.dy;
  const dotCount = s.on !== 0 ? (s.dots & 3) : 0;
  return Object.freeze({
    back: Object.freeze({ x, y: y + k.back.dy, w: k.back.w, h: k.back.h, alphaPct: (90 - 10 * s.slide) & 0xff, rgb: k.back.rgb }),
    icon: Object.freeze({ child: k.child, x: x + k.icon.dx, y, anchor: k.icon.anchor }),
    dots: Object.freeze(Array.from({ length: dotCount }, (unused, i) => Object.freeze({
      x: x + k.dot.dx + k.dot.pitch * i, y: y + k.dot.dy, w: k.dot.size, h: k.dot.size, rgb: k.dot.rgb,
    }))),
  });
}

/** The actor badge (GameFrame_Render @ 0x45874 `drawUIBack(0, 0x1e, 3)` ->
 *  kind 3 @ 0x444d0): while the item-use actor is NOT the hero
 *  (GameData_getCurUserIsHero @ 0x40054: s8 _useData[3] vs s8
 *  _iCurPlayerIdx), i/IMG_GUI child 11 at (x+3, y+1) anchor 9 (@ 0x444e4
 *  `mov r1,#0xb`, @ 0x444e0 anchor 9 — child 11, not 9) and the actor's name
 *  (ItemData_CharGetName @ 0x569d4 = d/DI_0 column 5) in white
 *  (@ 0x444fc) LEFT-aligned at (x+0x14, y+5) through ItemData_DrawText
 *  at 0x5681c. Returns null when the hero is the actor. */
export const ROP2_HUD_ACTOR_BADGE = Object.freeze({
  x: 0, y: 0x1e, child: 11, icon: Object.freeze({ dx: 3, dy: 1, anchor: 9 }),
  name: Object.freeze({ dx: 0x14, dy: 5, color: '#ffffff' }),
});

/**
 * @param {any} game
 */
export function rop2ActorBadgePlan(game) {
  if (!game || typeof game !== 'object') return null;
  const s8 = (/** @type {any} */ v) => (((Number(v) | 0) & 0xff) << 24) >> 24;
  const actor = s8(game.useDataChar);
  if (actor === s8(game.heroChar)) return null; // getCurUserIsHero -> drawUIBack returns @ 0x444d8
  const b = ROP2_HUD_ACTOR_BADGE;
  return Object.freeze({
    actor,
    icon: Object.freeze({ child: b.child, x: b.x + b.icon.dx, y: b.y + b.icon.dy, anchor: b.icon.anchor }),
    name: Object.freeze({ x: b.x + b.name.dx, y: b.y + b.name.dy, color: b.name.color }),
  });
}

/** GameFrame_drawUI @ 0x42b0c as ordered draws from the LIVE words: the
 *  bottom bar (0, H-0x32, W, 0x32) @ 0x42b60, the top bar (0, 0, W, 0x32)
 *  at 0x42b7c (both black DM_FillRectRGB), then the top strip and the
 *  vertically mirrored bottom strip. At or below H = 300 the whole call is a
 *  no-op (@ 0x42b2c). `strip` = the decoded i/IMG_SPACE child box.
 * @param {number} lcdW
 * @param {number} lcdH
 * @param {any} [opts]
 */
export function rop2HudDrawUIPlan(lcdW, lcdH, opts = {}) {
  const { spaceFrm = 0, strip = { w: ROP2_HUD_SPACE_STRIP.w, h: ROP2_HUD_SPACE_STRIP.h } } = opts;
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH) || lcdW <= 0 || lcdH <= 0) {
    throw new RangeError(`rop2 hud: drawUI needs the LIVE integer lcd words, got ${String(lcdW)}x${String(lcdH)} (never bake the display)`);
  }
  const s = ROP2_HUD_SPACE_STRIP;
  if (lcdH <= s.minLcdH) return Object.freeze({ skipped: true, bars: Object.freeze([]), strips: Object.freeze([]) });
  const cx = lcdW >> 1; // _lcdG[0x48]
  const alpha255 = rop2HudSpaceAlpha255(spaceFrm);
  const [tx, ty] = applyAnchor(cx, s.barH - strip.h, strip.w, strip.h, s.anchor);
  const [bx, by] = applyAnchor(cx, lcdH - s.barH, strip.w, strip.h, s.anchor);
  return Object.freeze({
    skipped: false,
    bars: Object.freeze([
      Object.freeze({ x: 0, y: lcdH - s.barH, w: lcdW, h: s.barH, rgb: '#000000' }),
      Object.freeze({ x: 0, y: 0, w: lcdW, h: s.barH, rgb: '#000000' }),
    ]),
    strips: Object.freeze([
      Object.freeze({ x: tx, y: ty, w: strip.w, h: strip.h, vflip: false, alpha255 }),
      Object.freeze({ x: bx, y: by, w: strip.w, h: strip.h, vflip: true, alpha255 }),
    ]),
  });
}

/** Ordered inclusive idle zones (GameFrame_checkTouchPoint 0x42e5c native
 *  order: quick row first @ 0x42e84, situ '*' @ 0x42f08, right softkey
 *  at 0x42ea8). Outside every zone: null — RoP2 falls through to the world
 *  cursor, it never consumes band gaps. */
export const ROP2_HUD_IDLE_ZONES = Object.freeze([
  { x0: 45, x1: 75, y0: 365, y1: 395, key: '1', action: 'cursor-reset' },
  { x0: 75, x1: 105, y0: 365, y1: 395, key: '3', action: 'item-menu' },
  { x0: 105, x1: 135, y0: 365, y1: 395, key: '7', action: 'short-menu' },
  { x0: 135, x1: 165, y0: 365, y1: 395, key: '9', action: 'short-menu' },
  { x0: 165, x1: 195, y0: 365, y1: 395, key: '0', action: 'quicksave' },
  { x0: 0, x1: 27, y0: 384, y1: 400, key: '*', action: 'situ-event', situGated: true },
  { x0: 200, x1: 240, y0: 384, y1: 400, key: 'CLR', action: 'notebook' },
]);

/** Live RoP2 idle bottom hit zones (GameFrame_selectQuickMenu @ 0x42cbc &
 *  GameFrame_checkTouchPoint @ 0x42e5c), returning ROP2_HUD_IDLE_ZONES at 240x400.
 * @param {number} [lcdW]
 * @param {number} [lcdH]
 */
export function rop2HudIdleZones(lcdW = 240, lcdH = 400) {
  const w = lcdW | 0;
  const h = lcdH | 0;
  if (w === 240 && h === 400) return ROP2_HUD_IDLE_ZONES;
  const cx = w >> 1;
  const qx0 = cx - 0x4b; // (CX - 0x44) - 7
  const qy0 = h - 35; // (H - 0x1c) - 7
  const qy1 = h - 5;
  const quickKeys = [
    { key: '1', action: 'cursor-reset' },
    { key: '3', action: 'item-menu' },
    { key: '7', action: 'short-menu' },
    { key: '9', action: 'short-menu' },
    { key: '0', action: 'quicksave' },
  ];
  return Object.freeze([
    ...quickKeys.map((entry, i) => ({
      x0: qx0 + i * 30, x1: qx0 + (i + 1) * 30, y0: qy0, y1: qy1, ...entry,
    })),
    { x0: 0, x1: 27, y0: h - 16, y1: h, key: '*', action: 'situ-event', situGated: true },
    { x0: w - 40, x1: w, y0: h - 16, y1: h, key: 'CLR', action: 'notebook' },
  ]);
}

/** Event-owner softkey zones (EventMgr_checkTouchPoint 0x39b04 →
 *  MainFrame_checkPointSoftKey 0x5bb2c, @ 0x5baa0-0x5babc): the rects are
 *  _lcdG-DERIVED — SoftKey2 x0=W-42, y0=H-17, w=40, h=15 (numerically
 *  RoP1-identical); pass the LIVE device words (sweep-dialogue-select D4).
 * @param {number} lcdW
 * @param {number} lcdH
 */
export function rop2HudEventZones(lcdW, lcdH) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH)) {
    throw new RangeError(`rop2 hud: event zones need the LIVE integer lcd words, got ${String(lcdW)}x${String(lcdH)} (never bake the display)`);
  }
  return Object.freeze({
    right: Object.freeze({ x0: lcdW - 42, x1: lcdW - 2, y0: lcdH - 17, y1: lcdH - 2 }),
    left: Object.freeze({ x0: 0, x1: 40, y0: lcdH - 17, y1: lcdH - 2 }),
  });
}
/** 240x400 REFERENCE instance of rop2HudEventZones(240, 400) — [198..238]x
 *  [383..398] / [0..40]x[383..398]; live consumers call the function. */
export const ROP2_HUD_EVENT_ZONES = Object.freeze({
  right: Object.freeze({ x0: 198, x1: 238, y0: 383, y1: 398 }),
  left: Object.freeze({ x0: 0, x1: 40, y0: 383, y1: 398 }),
});

/** Pack 2 descriptor (registry game-2 `hud`). */
export const ROP2_HUD_DESCRIPTOR = Object.freeze({
  id: 2,
  uiRecord: ROP2_HUD_UI_RECORD,
  touchRecord: ROP2_HUD_TOUCH_RECORD,
  childDims: ROP2_HUD_CHILD_DIMS,
  bandFill: ROP2_HUD_BAND_FILL,
  menuLabel: ROP2_HUD_MENU_LABEL,
  skipLabel: ROP2_HUD_SKIP_LABEL,
  quickRow: ROP2_HUD_QUICK_ROW,
  letterboxBands: ROP2_HUD_LETTERBOX_BANDS,
  idleZones: ROP2_HUD_IDLE_ZONES,
  idleZonesOf: rop2HudIdleZones,
  eventZones: ROP2_HUD_EVENT_ZONES, // reference instance — live reads use eventZonesOf
  eventZonesOf: rop2HudEventZones,
});

/** Pack 1 descriptor: EXACTLY the historical RoP1 constants above (the
 *  exported names stay the RoP1 source of truth; nothing here re-derives). */
export const ROP1_HUD_DESCRIPTOR = Object.freeze({
  id: 1,
  uiRecord: HUD_UI_RECORD,
  touchRecord: HUD_TOUCH_RECORD,
  childDims: HUD_CHILD_DIMS,
  childLeftMap: HUD_CHILD_LEFT_MAP,
  childRightMenu: HUD_CHILD_RIGHT_MENU,
  childDeco: HUD_CHILD_DECO,
  childRule: HUD_CHILD_RULE,
  childSkip: HUD_CHILD_SKIP,
  touchDims: HUD_TOUCH_DIMS,
  outerBands: HUD_OUTER_BANDS,
  outerLines: HUD_OUTER_LINES,
  outerLineRgb: HUD_OUTER_LINE_RGB,
  decoX0: HUD_DECO_X0,
  decoDx: HUD_DECO_DX,
  decoCount: HUD_DECO_COUNT,
  decoY: HUD_DECO_Y,
  rulePos: HUD_RULE_POS,
  leftLabel: HUD_LEFT_LABEL,
  rightLabel: HUD_RIGHT_LABEL,
  skipLabel: HUD_SKIP_LABEL,
  centerClips: HUD_CENTER_CLIPS,
  centerClipY: HUD_CENTER_CLIP_Y,
  centerClipH: HUD_CENTER_CLIP_H,
  hitRanges: HUD_HIT_RANGES,
  touchY0: HUD_TOUCH_Y0,
  touchY1: HUD_TOUCH_Y1,
});

/**
 * RoP2 idle bottom hit test (GameFrame_checkTouchPoint 0x42e5c order):
 * quick row (selectQuickMenu 0x42cbc) first, then the situ-gated '*'
 * zone, then the right softkey; every zone inclusive on all four edges
 * (MainFrame_isPointInZone 0x5ba4c). `situOn` mirrors the native
 * _isSituOn byte (0 = the '*' zone is inert and taps fall through).
 * Outside all zones null — RoP2 never consumes band gaps. Pure.
 */
/**
 * @param {any} hud
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any}
 */
function rop2IdleZonesFor(hud, lcdW, lcdH) {
  if (lcdW === undefined && lcdH === undefined) return hud.idleZones;
  if (typeof hud?.idleZonesOf === 'function') return hud.idleZonesOf(lcdW ?? 240, lcdH ?? 400);
  return rop2HudIdleZones(lcdW ?? 240, lcdH ?? 400);
}

/**
 * @param {any} zones
 * @param {number} x
 * @param {number} y
 * @param {any} situOn
 * @returns {{key:string,action:string}|null}
 */
function hitRoP2IdleZone(zones, x, y, situOn) {
  for (const zone of zones) {
    if (zone.situGated && situOn !== true) continue;
    if (x >= zone.x0 && x <= zone.x1 && y >= zone.y0 && y <= zone.y1) {
      return { key: zone.key, action: zone.action };
    }
  }
  return null;
}

/**
 * @param {number} x
 * @param {number} y
 * @param {any} hud
 * @param {any} [opts]
 * @returns {any}
 */
export function hitTestRoP2IdleBottom(x, y, hud = ROP2_HUD_DESCRIPTOR, opts = {}) {
  const { situOn = false, lcdW, lcdH } = opts;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const zones = rop2IdleZonesFor(hud, lcdW, lcdH);
  if (y < zones[0].y0 || y > zones[zones.length - 1].y1) return null;
  return hitRoP2IdleZone(zones, x, y, situOn);
}

/**
 * True for an inclusive-roP2-point inside one event-owner zone.
 * @param {any} zone
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function isPointInRoP2Zone(zone, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return x >= zone.x0 && x <= zone.x1 && y >= zone.y0 && y <= zone.y1;
}

/**
 * Owner/mode plan for one scene build. Returns
 * `{ outer, bottom, textRight }` where bottom is 'full'|null and
 * textRight is 'menu'|'skip'|null (the EventMgr framed-text right
 * label: MENU/CLR when a select popup waits, SKIP otherwise, only for
 * framed modes 0/1 — never for centered mode 2/3).
 *
 * Inputs are plain snapshot fields (never the live session):
 * - `snap`: session snapshot or null (null/error => no HUD).
 *   `snap.alpha` is the host inverse overlay scalar (native
 *   `_screenAlpha`, dynsym 0x8ba30): 0 suppresses the EventMgr
 *   map/outer branch, nonzero/negative shows it.
 * - `skipMap`: centered textmode2 layout skips the map (no outer, no
 *   framed-text label there).
 * - `menuOpen`: notebook map backdrop — outer only, never the full
 *   bottom or gameplay pointer.
 * - `minimapOpen`: minimap underlay rebuild (GMenuFrame_drawMap 0x3afe0:
 *   black + drawMap + GameFrame_drawGameOutUI only before the alpha-0xc8
 *   dim) — outer only, never the full bottom, the framed-text label, or
 *   the timer.
 * - `minigameOpen`: live minigames own their renderer/input; no HUD.
 *
 * Room-idle (wait null, no error, empty queue) is the ONLY owner that
 * enables the full bottom + seven-key pointer; a live function queue
 * under wait null is EventMgr-active, not idle. Active EventMgr phases
 * (dialogue/select/popup plus nontext animation/camera/fade/delay/
 * title/cursor/switch/scene/image/effect/yield waits) get map-visible
 * outer only — never the full bottom. The framed-text right label is
 * an independent branch: alpha0 suppresses map/outer but framed text
 * with its right label can still draw over the background. Terminal
 * waits (minigame/gameover/credits/blocked) get none. Pure.
 */
/**
 * @returns {{outer:boolean,bottom:null,textRight:null}}
 */
function hudPlanNone() {
  return { outer: false, bottom: null, textRight: null };
}

/**
 * @param {any} wait
 * @returns {boolean}
 */
function isTerminalHudWait(wait) {
  return wait === 'minigame' || wait === 'gameover' || wait === 'credits' || wait === 'blocked';
}

/**
 * @param {any} wait
 * @returns {boolean}
 */
function isDialogueHudWait(wait) {
  return wait === 'dialogue' || wait === 'select' || wait === 'popup';
}

/**
 * Native EventMgr_drawMap 0x37880..378a4 gates map+outer on
 * `_screenAlpha != 0` (GOT 0x76bc0 -> _screenAlpha 0x8ba30): the host
 * inverse scalar alpha0 means solid background (no map, no outer),
 * nonzero/negative draws outer when the map branch is taken.
 * @param {any} snap
 * @param {any} skipMap
 * @returns {boolean}
 */
function hudMapVisible(snap, skipMap) {
  return skipMap !== true && snap.alpha !== 0;
}

/**
 * Framed-text right label for dialogue/select/popup waits (null when the
 * dialogue is centered or the map is skipped).
 * @param {any} ctx
 * @returns {any}
 */
function hudTextRight(ctx) {
  const dialogue = ctx.snap.dialogue ?? null;
  if (!dialogue || ctx.skipMap === true) return null;
  const mode = dialogue.mode ?? null;
  if (isCenteredDialogue(dialogue, mode)) return null;
  return ctx.wait === 'select' ? 'menu' : 'skip';
}

/**
 * @param {any} dialogue
 * @param {any} mode
 * @returns {boolean}
 */
function isCenteredDialogue(dialogue, mode) {
  return mode === 2 || mode === 3 || (mode === null && !dialogue.face);
}

/**
 * @param {any} snap
 * @param {any} [opts]
 * @returns {any}
 */
export function planHudForSnapshot(snap, opts = {}) {
  const { skipMap = false, menuOpen = false, minigameOpen = false, minimapOpen = false } = opts;
  if (minigameOpen) return hudPlanNone();
  if (!snap || typeof snap !== 'object' || snap.error) return hudPlanNone();
  if (menuOpen || minimapOpen) return { outer: true, bottom: null, textRight: null };
  const wait = snap.wait ?? null;
  const queueEmpty = !Array.isArray(snap.queue) || snap.queue.length === 0;
  if (wait === null && queueEmpty) {
    return { outer: true, bottom: 'full', textRight: null };
  }
  if (isTerminalHudWait(wait)) return hudPlanNone();
  const mapVisible = hudMapVisible(snap, skipMap);
  if (isDialogueHudWait(wait)) {
    return { outer: mapVisible, bottom: null, textRight: hudTextRight({ snap, wait, skipMap }) };
  }
  // Remaining active-event owners (nontext animation/camera/fade/delay/
  // title/cursor/switch/scene/image/effect/yield phases, or a live
  // function queue under wait null): outer-only when the map is
  // visible; never the full bottom or seven-key pointer.
  return { outer: mapVisible, bottom: null, textRight: null };
}

/**
 * Validate decoded HUD art shapes before painting: every manifest child
 * of the ACTIVE pack's HUD record with exact dims (six p/_IMG_G_UI
 * children for RoP1, seventeen i/IMG_GUI children for RoP2) plus the
 * 76x12 touch strip when the full bottom needs it. Throws a diagnosed
 * error (caller pauses with the previous complete frame preserved);
 * never a silent fallback. Pure over { width, height } entries.
 */
/**
 * @param {any} uiImages
 * @param {any} touchImage
 * @param {any} [opts]
 * @returns {boolean}
 */
export function validateHudAssets(uiImages, touchImage, opts = {}) {
  const { needTouch = false, hud = ROP1_HUD_DESCRIPTOR } = opts;
  const dims = hud.id === 2 ? ROP2_HUD_DESCRIPTOR.childDims : HUD_CHILD_DIMS;
  const record = hud.id === 2 ? ROP2_HUD_UI_RECORD : HUD_UI_RECORD;
  if (!Array.isArray(uiImages) || uiImages.length !== dims.length) {
    throw new Error(
      `hud: ${record} holds ${Array.isArray(uiImages) ? uiImages.length : 'no'} images, need ${dims.length}`,
    );
  }
  uiImages.forEach((image, index) => {
    const want = dims[index];
    if (!image || image.width !== want.w || image.height !== want.h) {
      throw new Error(
        `hud: ${record}[${index}] is ${image?.width}x${image?.height}, need ${want.w}x${want.h}`,
      );
    }
  });
  if (needTouch && hud.touchRecord) {
    if (!touchImage || touchImage.width !== HUD_TOUCH_DIMS.w || touchImage.height !== HUD_TOUCH_DIMS.h) {
      throw new Error(
        `hud: ${HUD_TOUCH_RECORD} is ${touchImage?.width}x${touchImage?.height}, need ${HUD_TOUCH_DIMS.w}x${HUD_TOUCH_DIMS.h}`,
      );
    }
  }
  return true;
}
