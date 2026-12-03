/** RoP2 (game pack 2) op64/65 SELECT BOX draw-plan + the ONE frozen row
 *  geometry table. Pure: returns ordered draw ops, owns no clock and no
 *  state. src/ui/rop2 and src/game/rop2 consumers MUST import these numbers
 *  from here — nothing else may re-type them. Spec:
 *  .analysis/rop2/spec-port/select.md (every value cited below to
 *  assets/guest/libroomofprey2.arm32).
 *
 * Native sources:
 *  - `EventMgr_setSelect 0x3c690`: op64 = 8 tokens/3 rows, op65 = 6 tokens/
 *    2 rows (0x3c6ac/0x3c6b0/0x3c6b8/0x3c6bc); row width 161 (0x3c714
 *    mvn r3,#0x5e -> 0xa1), boxX = (lcdW-161)>>1 = 39 (0x3c7bc-0x3c7c8),
 *    state byte +0x16 = 4.
 *  - `HEIGHT_HAN = 11` (onStartApp 0x2e6e4 -> HF_Initialize 0x52e44).
 *  - `EventMgr_drawSelectBar 0x3a514`: wrap width = 161-14 = 147 (0x3a554
 *    sub r7,sl,#0xe), rowH = 11*lines + 5 + 5*(lines-1) = 16*lines
 *    (0x3a584-0x3a5a0).
 *  - `EventMgr_drawSelect 0x3d8fc`: contentH = 16*TL + 11*RC - 20
 *    (0x3c750-0x3c790); boxY = showY + ((H-74-showY)-contentH)>>1
 *    (0x3c7d4-0x3c7f4); boxH_draw = 16*TL + 5*RC + 5 (0x3da0c-0x3da40);
 *    backdrop = FillRectAlpha(0, boxY-5, _lcdG[0x4c] (LIVE), boxH_draw, 80%, #191817)
 *    (0x3da60 mov ip,#0x50, literal 0x3dc90); row y advances rowH+5
 *    (0x3dbcc-0x3dbd8).
 *  - timer block gate: only while (i16)+0x18 > 0 (0x3da88-0x3da90);
 *    pill (CX-51, yBase, 102, 12), underline (CX-50, yBase+12, 100, 1)
 *    both 80% #191817 (0x3dac0-0x3db08); drawSTimer at x = CX-0x2b = 77,
 *    y = yBase+1 (0x3db1c).
 *  - `EventMgr_drawSTimer 0x3d484`: i/IMG_STIMER 77x9 -> frameWidth = 77/11
 *    = 7 (0x3d4e8-0x3d50c magic 0xBA2E8BA3 >> 35), cell height = image
 *    height (9); tens at (x,y) srcX=7*tens, ones at (x+fw-1,y), unit glyph
 *    cell 10 at (x+2fw-1,y) srcX=70 (0x3d5d4/0x3d650/0x3d664); bar bg
 *    (x+3fw+2 -> 94, y+4, 65, 2) #6d7867 + fill w = floor(sec*65/total)
 *    #deead3 (0x3d6cc-0x3d724).
 *  - expiry: displaySeconds = 0 forces the OK-commit (0x3d728-0x3d770) —
 *    digits 15..1 then commit the moment it WOULD show 0 (elapsed >
 *    total-1000).
 *  - `MenuFrame_drawSelRectColor 0x62d48`: selected row body (x+3,y,w-6,h)
 *    #6d7867 + edge bands #deead3; unselected FillRectAlpha(x+4,y,w-8,h)
 *    #303125 (0x3a5bc-0x3a6b8); text (x+7,y+3) white / #5c5c5c.
 *  - `EventMgr_checkTouchSelect 0x3999c`: row zones (boxX, y_i, 161, rowH)
 *    inclusive (MainFrame_isPointInZone 0x5ba4c); FIRST tap on a non-current
 *    row moves the cursor (0x39ac0), tap on the CURRENT row posts key -5
 *    (0x39ad4). Back zones first: MenuFrame_selectClear 0x61c28 -> (0,
 *    H-9, W, 9) and (W-50, H-30, 50, 30) fire key -16.
 *  - `EventMgr_drawSelect` close animation 0x3d918/0x3dbf8: SEL+0x1c 0=open,
 *    1..7 index the fade tables @0x85fcc, 8 closes; the counter advances
 *    only when MainFrame[0] bit0 is clear (0x3dc00 tst r3,#1).
 */
import {
  applyAnchor } from '../../../platform/primitives/anchors.js';
import { rope2LineCount } from './text.js';
import { alphaFraction,
} from '../../../platform/primitives/alpha-domains.js';
import { dmFillRectRGB, dmFillRectAlphaRGB, rop2MenuFrameSelRectColor } from './prim565.js';
import { LOGICAL_WIDTH, LOGICAL_HEIGHT } from '../../../resources/maps.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../core/patches/policy.js';

/** THE frozen select table — single source of truth for every consumer.
 *  DEVICE VALUES ARE NEVER BAKED: every _lcdG-derived coordinate is a
 *  function of the LIVE device words (lcdW/lcdH/CX) — the callers read them
 *  off the device canvas (DM_Initialize @0x37de8 stores W at _lcdG[0x4c], H
 *  at [0x4e], CX=W>>1 at [0x48], CY=H>>1 at [0x4a]). 39/141/69/77/94/70/…
 *  are the 240-wide values; on a 320-wide phone every one of them moves. */
export const ROP2_SELECT = Object.freeze({
  box: Object.freeze({
    x: (lcdW = LOGICAL_WIDTH) => (lcdW - 161) >> 1, // 0x3c7bc-0x3c7c8: ldrsh _lcdG[0x4c]; sub #0xa1; asr #1 — 39 @240
    w: 161, // 0x3c714 (0xa1)
    textInsetX: 7, // drawSelectBar 0x3a60c add r1,r8,#7
    textInsetY: 3, // 0x3a614 add r2,sb,#3
    wrapWidth: 147, // 161-14 — 0x3a554
    rowGap: 5, // 0x3dbd8 add r4,r4,#5
    heightHan: 11, // onStartApp 0x2e6e4
    lineHeight: 16, // 11 + 5 — rowH = 16*lines (0x3a584-0x3a5a0)
    backdropColor: '#191817', // 0x3dc90
    backdropAlphaPct: 80, // 0x3da60 mov ip,#0x50
    contentH: (totalLines, rowCount) => 16 * totalLines + 11 * rowCount - 20, // 0x3c750-0x3c790
    boxHDraw: (totalLines, rowCount) => 16 * totalLines + 5 * rowCount + 5, // 0x3da0c-0x3da40
    boxY: (showY, contentH, lcdH = LOGICAL_HEIGHT) => showY + (((lcdH - 74 - showY) - contentH) >> 1), // 0x3c7d4-0x3c7f4 (arithmetic >>1; _lcdG[0x4e]-0x4a)
  }),
  ops: Object.freeze({ 64: Object.freeze({ tokens: 8, rows: 3 }), 65: Object.freeze({ tokens: 6, rows: 2 }) }), // 0x3c6ac-0x3c6bc
  rowColors: Object.freeze({
    selectedBody: '#6d7867', // 0x3a6c8
    selectedAltBody: '#202020', // 0x3a6d4 — the altFlag arm body (edges stay #deead3)
    selectedEdges: '#deead3', // 0x3a6cc
    unselectedBody: '#303125', // 0x3a6d8
    textSelected: '#ffffff', // mvn r0,#0xff000000 @0x3a5f0
    textUnselected: '#5c5c5c', // 0x3a6dc
    selectedAlphaPct: 100, // open-state frame alpha
    unselectedAlphaPct: 80,
  }),
  twoTap: Object.freeze({
    rule: 'first tap on a non-current row moves the cursor ONLY; a tap on the already-current row fires key -5 (confirm)', // 0x39ab8-0x39ae0
    move: 'move',
    confirm: 'confirm',
  }),
  // Device-relative back zones (MenuFrame_selectClear @0x61c28): entry i is
  // the rect (x, lcdH+dy, w, h) — the 0x61c64 arm is (0, H-9, W, 9) with W
  // LIVE (`ldrsh _lcdG[0x4c]`-class width is the full row), the 0x61c94 arm
  // (W-50, H-30, 50, 30). Zones must be resolved against the live device.
  backZones: Object.freeze([
    Object.freeze({ x: 0, dy: -9, fullWidth: true, h: 9 }), // 0x61c64 (H-9; w = LIVE lcdW)
    Object.freeze({ dx: -50, dy: -30, w: 50, h: 30 }), // 0x61c94 (W-0x32, H-0x1e)
  ]), // both route key -16 (open menu; pauses the countdown)
  timer: Object.freeze({
    record: 'i/IMG_STIMER', // EventMgr_STimerOn 0x3a4cc/0x3a4d4 + literal string 0x85ff8
    width: 77, height: 9, cells: 11, frameWidth: 7, // 77/11 magic-div @0x3d4e8-0x3d50c
    unitCell: 10, // seconds-unit glyph cell index (0x3d64c mov r3,#0xa)
    gate: 'shown ONLY while timerTotalSec > 0 (untimed selects never draw or tick) @0x3da88',
    msPerSec: 1000, // 0x3c80c mul r0,r2,#0x3e8
    // Every timer rect hangs off _lcdG[0x48] (CX, LIVE — DM_Initialize
    // @0x37e6c stores W>>1): the fields are CX-relative offsets, never x
    // literals (69/70/77/94 are the 240-wide values).
    pill: Object.freeze({ dx: -0x33, w: 102, h: 12, color: '#191817', alphaPct: 80 }), // 0x3dacc sub r1,r1,#0x33 / mov r3,#0x66 / add r2,r6,#0xc
    underline: Object.freeze({ dx: -0x32, dy: 12, w: 100, h: 1, color: '#191817', alphaPct: 80 }), // 0x3daf8 sub r1,r1,#0x32 / mov r3,#0x64
    digitsDx: -0x2b, // drawSTimer x = CX-0x2b — 0x3db1c sub r0,r0,#0x2b
    digitDx: Object.freeze([0, 6, 13]), // x, x+fw-1, x+2fw-1 (0x3d5d4/0x3d650)
    digitYDy: 1, // drawSTimer y = yBase+1 (@0x3db14 add fp,fp,#1)
    bar: Object.freeze({ dx: -0x1a, dy: 5, w: 65, h: 2, bg: '#6d7867', fill: '#deead3' }), // 0x3d6cc-0x3d724 (94 = CX-26 @240)
    displaySeconds: 'floor((remainingMs % 3600000 % 60000) / 1000); 0 once remaining <= 0 — the MODULO form commits at exact minute boundaries too (0x3d7f4/0x3d520)',
  }),
  close: Object.freeze({
    altFlags: Object.freeze([1, 0, 1, 0, 0, 0, 0]), // @0x85fcc+0x10 — selected row blinks
    selectedAlpha: Object.freeze([100, 100, 100, 100, 100, 50, 0]), // +0x18
    unselectedAlpha: Object.freeze([80, 80, 80, 50, 0, 0, 0]), // +0x20
    everyOtherFrame: true, // 0x3dc00 tst r3,#1
    closeAt: 8, // 0x3d91c cmp r2,#8 -> closeEvtPopup 0x39780
    timeoutStartsAt: 2, // expiry lands after the fade read -> that frame's increment takes 1 -> 2
  }),
});

/* -------------------------------------------------------------- geometry */

function requireInt(v, what, min = -Infinity, max = Infinity) {
  if (!Number.isInteger(v) || v < min || v > max) throw new RangeError(`rop2 select: ${what} = ${v}`);
  return v;
}

/** Full box geometry from the option line counts (native HF_GetLineCount at
 *  width 147). `showY` = Map_getShowY() (0 by default in a plain room).
 *  `lcdW`/`lcdH` are the LIVE device words (the host passes the canvas
 *  dimensions; defaults are the 240x400 reference only).
 *  Returns frozen {boxX, boxY, contentH, boxHDraw, yBase, lcdW, lcdH, cx,
 *  rows:[{i,x,y,w,h}]} — rows INCLUSIVE zones: hit ⇔ x in [row.x, row.x+w]
 *  && y in [row.y, row.y+h] (MainFrame_isPointInZone 0x5ba4c). */
export function rop2SelectGeometry({ lineCounts = [], showY = 0, lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT } = {}) {
  requireInt(showY, 'showY');
  requireInt(lcdW, 'lcdW', 1);
  requireInt(lcdH, 'lcdH', 75); // H-74 must stay positive for the boxY arm
  if (!Array.isArray(lineCounts) || lineCounts.length < 2 || lineCounts.length > 3) {
    throw new RangeError(`rop2 select: rowCount ${lineCounts.length} (op64=3, op65=2)`);
  }
  const lines = lineCounts.map((n, i) => requireInt(n, `lineCounts[${i}]`, 1));
  const rc = lines.length;
  const tl = lines.reduce((a, b) => a + b, 0);
  const boxX = ROP2_SELECT.box.x(lcdW);
  const contentH = ROP2_SELECT.box.contentH(tl, rc);
  const boxY = ROP2_SELECT.box.boxY(showY, contentH, lcdH);
  const boxHDraw = ROP2_SELECT.box.boxHDraw(tl, rc);
  let y = boxY;
  const rows = lines.map((n, i) => {
    const h = ROP2_SELECT.box.lineHeight * n;
    const row = Object.freeze({ i, x: boxX, y, w: ROP2_SELECT.box.w, h });
    y += h + ROP2_SELECT.box.rowGap;
    return row;
  });
  return Object.freeze({
    boxX, boxY, contentH, boxHDraw, totalLines: tl, rowCount: rc, lcdW, lcdH, cx: lcdW >> 1,
    yBase: boxY - 5 + boxHDraw, // 0x3daac-0x3dab0
    rows: Object.freeze(rows),
  });
}

/** Convenience: line counts straight from option strings (native wraps at 147
 *  with the pack-2 HF metrics and ';' hard breaks — rope2LineCount). */
export function rop2SelectGeometryFromTexts(texts, { showY = 0, lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT } = {}) {
  return rop2SelectGeometry({
    lineCounts: texts.map((t) => rope2LineCount(t, ROP2_SELECT.box.wrapWidth)),
    showY, lcdW, lcdH,
  });
}

/** Row hit test — inclusive on all four edges natively (0x39aa8); exclusive drawn bounds under ROP2-B17. */
function resolveSelectRowChoice(opts, geometry) {
  if (Number.isInteger(opts?.sel)) return opts.sel;
  if (Number.isInteger(opts?.currentSel)) return opts.currentSel;
  return Number.isInteger(geometry?.sel) ? geometry.sel : null;
}

export function selectRowAt(x, y, geometry, opts = null) {
  if (!geometry || !Array.isArray(geometry.rows)) return -1;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? geometry?.policy);
  const sel = resolveSelectRowChoice(opts, geometry);
  // Approved ROP2-B17 (S05-R7-01, ROP1-B28 analog): select-bar touch hit test uses exclusive drawn bounds.
  const useDrawn = applyRoP2Patch(policy, 'ROP2-B17', 'EventMgr_checkTouchPoint:select-drawn-bounds', { x, y, sel });
  for (const row of geometry.rows) {
    if (!useDrawn) {
      if (x >= row.x && x <= row.x + row.w && y >= row.y && y <= row.y + row.h) return row.i;
      continue;
    }
    const inset = sel !== null && row.i !== sel ? 4 : 0;
    if (x >= row.x + inset && x < row.x + row.w - inset && y >= row.y && y < row.y + row.h) return row.i;
  }
  return -1;
}

/** Native two-tap outcome (0x39ab8-0x39ae0). */
export function selectTapOutcome(row, currentSel) {
  if (row < 0) return 'none';
  return row === currentSel ? ROP2_SELECT.twoTap.confirm : ROP2_SELECT.twoTap.move;
}

/** Menu/select softkey back zones checked BEFORE rows (selectClear 0x61c28),
 *  resolved against the LIVE device rect (defaults = the 240x400 reference). */
export function rop2SelectBackZones(lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT) {
  return Object.freeze(ROP2_SELECT.backZones.map((z) => Object.freeze({
    x: z.dx === undefined ? z.x : lcdW + z.dx,
    y: lcdH + z.dy,
    w: z.fullWidth ? lcdW : z.w,
    h: z.h,
  })));
}

export function selectBackZoneAt(x, y, { lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT } = {}) {
  const zones = rop2SelectBackZones(lcdW, lcdH);
  for (let i = 0; i < zones.length; i += 1) {
    const z = zones[i];
    if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return i;
  }
  return -1;
}

/** The countdown VALUE the native presents (EventMgr_drawSTimer
 *  0x3d77c-0x3d884 + forced-zero 0x3d520): remaining = limit - elapsed;
 *  displaySeconds = remaining<=0 ? 0 : floor(remaining % 3600000 % 60000 /
 *  1000). expired (=> OK commit, 0x3d728) when displaySeconds <= 0 and no
 *  answer landed yet. 15 s commits past 14000 ms elapsed, NOT at 15000. */
export function rop2SelectTimerValue(totalSec, elapsedMs, opts = null) {
  requireInt(totalSec, 'totalSec', 1);
  // ORIGINAL-BUG P2-S01-R5-01 (gated under Approved ROP2-B24): EventMgr_drawSTimer @0x3d77c-@0x3d8dc computes signed remaining = limit - elapsed without clamping negative elapsedMs; elapsed -2000 on 15s draws 17s and a 73px fill bar over the 65px background
  if (!Number.isFinite(elapsedMs)) throw new RangeError(`rop2 select: elapsedMs ${elapsedMs}`);
  const effectiveElapsed = elapsedMs < 0
    && applyRoP2Patch(resolveRoP2PatchPolicy(opts?.policy), 'ROP2-B24', 'EventMgr_drawSTimer:clamp-negative-elapsed', { totalSec, elapsedMs })
    ? 0
    : elapsedMs;
  const remaining = totalSec * ROP2_SELECT.timer.msPerSec - effectiveElapsed;
  const displaySeconds = remaining <= 0 ? 0 : Math.floor((remaining % 3600000) % 60000 / 1000);
  // ORIGINAL-BUG P2-S10-04: EventMgr_drawSTimer @0x3d728 commits choice when floored display seconds reach 0 (~14s) rather than remaining ms <= 0
  return { remaining, displaySeconds, expired: displaySeconds <= 0 };
}

/* ------------------------------------------------------------- draw plan */

function requirePlan(cond, msg) {
  if (!cond) throw new Error(`rop2 select plan: ${msg}`);
}

/** Ordered ops for one select frame. `state`:
 *  { geometry (from rop2SelectGeometry), texts:[..], sel,
 *    timer: null | { totalSec, elapsedMs }, closePhase: 0..8 }.
 *  Paint order per 0x3d8fc: backdrop -> timer block (timed only) -> rows.
 *  closePhase!=0 applies the fade table alphas (phase f = closePhase-1);
 *  a timeout path uses closePhase start 2 per ROP2_SELECT.close. */
export function describeRoP2SelectDraw(state = {}) {
  const g = state.geometry;
  requirePlan(g && Array.isArray(g.rows) && g.rows.length >= 2, 'geometry required');
  const texts = state.texts ?? [];
  requirePlan(texts.length === g.rows.length, 'one text per row');
  const sel = requireInt(state.sel ?? 0, 'sel', 0, g.rows.length - 1);
  const closePhase = requireInt(state.closePhase ?? 0, 'closePhase', 0, 8);
  const c = ROP2_SELECT.close;
  const phase = closePhase >= 1 && closePhase <= 7 ? closePhase - 1 : -1;
  const selAlpha = phase >= 0 ? c.selectedAlpha[phase] : ROP2_SELECT.rowColors.selectedAlphaPct;
  const unselAlpha = phase >= 0 ? c.unselectedAlpha[phase] : ROP2_SELECT.rowColors.unselectedAlphaPct;
  const selTextBlink = phase >= 0 && c.altFlags[phase] === 1;

  requirePlan(Number.isInteger(g.lcdW) && g.lcdW >= ROP2_SELECT.box.w, 'geometry.lcdW must be the live device width (never bake 240)'); // 0x3da44 FillRectAlpha width = _lcdG[0x4c]
  const draws = [{ kind: 'rect', x: 0, y: g.boxY - 5, w: g.lcdW, h: g.boxHDraw, color: ROP2_SELECT.box.backdropColor, alphaPct: ROP2_SELECT.box.backdropAlphaPct }]; // 0x3da44-0x3da7c (FillRectAlpha(0, boxY-5, _lcdG[0x4c], boxHDraw))

  if (state.timer) {
    const { totalSec, elapsedMs, displaySeconds: explicitDisplaySeconds } = state.timer;
    requireInt(totalSec, 'timer.totalSec', 1);
    const fallback = rop2SelectTimerValue(totalSec, elapsedMs, { policy: state?.policy });
    const displaySeconds = Number.isInteger(explicitDisplaySeconds) && explicitDisplaySeconds >= 0
      ? explicitDisplaySeconds
      : fallback.displaySeconds;
    const expired = displaySeconds <= 0;
    const t = ROP2_SELECT.timer;
    requirePlan(Number.isInteger(g.cx), 'geometry.cx must be the live _lcdG[0x48] (W>>1) — never bake 120'); // 0x3dacc/0x3db1c read _lcdG[0x48]
    const cx = g.cx;
    const shown = Math.max(expired ? 0 : displaySeconds, 0); // expiry draws "00" (0x3d520 forces both srcX 0)
    const tens = Math.floor(shown / 10);
    const ones = shown % 10;
    const digitsX = cx + t.digitsDx; // 0x3db1c CX-0x2b
    draws.push({ kind: 'rect', x: cx + t.pill.dx, y: g.yBase, w: t.pill.w, h: t.pill.h, color: t.pill.color, alphaPct: t.pill.alphaPct });
    draws.push({ kind: 'rect', x: cx + t.underline.dx, y: g.yBase + t.underline.dy, w: t.underline.w, h: t.underline.h, color: t.underline.color, alphaPct: t.underline.alphaPct });
    draws.push({ kind: 'strip-cell', bank: 'STIMER', srcX: tens * t.frameWidth, x: digitsX, y: g.yBase + t.digitYDy, w: t.frameWidth, h: t.height });
    draws.push({ kind: 'strip-cell', bank: 'STIMER', srcX: ones * t.frameWidth, x: digitsX + t.digitDx[1], y: g.yBase + t.digitYDy, w: t.frameWidth, h: t.height });
    draws.push({ kind: 'strip-cell', bank: 'STIMER', srcX: t.unitCell * t.frameWidth, x: digitsX + t.digitDx[2], y: g.yBase + t.digitYDy, w: t.frameWidth, h: t.height });
    const fillW = Math.floor((displaySeconds * t.bar.w) / totalSec); // 0x3d6f8 ldrsh..mul 0x41 / idiv
    // EventMgr_drawSTimer's two bar fills are OPAQUE DM_FillRectRGB @0x3d6f0 /
    // @0x3d724 (no alpha slot) — never a pct-100 DM_FillRectAlphaRGB.
    draws.push({ kind: 'rect', x: cx + t.bar.dx, y: g.yBase + t.bar.dy, w: t.bar.w, h: t.bar.h, color: t.bar.bg });
    if (fillW > 0) draws.push({ kind: 'rect', x: cx + t.bar.dx, y: g.yBase + t.bar.dy, w: fillW, h: t.bar.h, color: t.bar.fill });
  }

  g.rows.forEach((row) => {
    const s = row.i === sel;
    if (s) {
      // @0x3a5b8 bne: the altFlag arm draws the frame at the SAME selAlpha
      // with the body literal @0x3a6d4 and skips HF_DrawText2 (@0x3a66c
      // branches past @0x3a620); the plain arm gates text on selAlpha
      // (cmp fp,#0 @0x3a5f8 / beq @0x3a5fc).
      draws.push(selTextBlink
        ? { kind: 'select-frame', x: row.x, y: row.y, w: row.w, h: row.h, alphaPct: selAlpha, body: ROP2_SELECT.rowColors.selectedAltBody }
        : { kind: 'select-frame', x: row.x, y: row.y, w: row.w, h: row.h, alphaPct: selAlpha }); // MenuFrame_drawSelRectColor 0x62d48
      if (!selTextBlink && selAlpha > 0) {
        draws.push({ kind: 'text', x: row.x + ROP2_SELECT.box.textInsetX, y: row.y + ROP2_SELECT.box.textInsetY, text: texts[row.i], color: ROP2_SELECT.rowColors.textSelected, width: ROP2_SELECT.box.wrapWidth, mode: 'left' });
      }
    } else {
      draws.push({ kind: 'rect', x: row.x + 4, y: row.y, w: row.w - 8, h: row.h, color: ROP2_SELECT.rowColors.unselectedBody, alphaPct: unselAlpha }); // 0x3a674 sub #8 (153 wide)
      // cmp sl,#0 @0x3a6b4 / bne @0x3a6b8: no label once unselAlpha is 0.
      if (unselAlpha > 0) {
        draws.push({ kind: 'text', x: row.x + ROP2_SELECT.box.textInsetX, y: row.y + ROP2_SELECT.box.textInsetY, text: texts[row.i], color: ROP2_SELECT.rowColors.textUnselected, width: ROP2_SELECT.box.wrapWidth, mode: 'left' });
      }
    }
  });
  // EventMgr_Render @0x3fc08 calls GameMenu_drawClrMenu @0x47304
  // unconditionally after drawSelect:
  // DM_FillRectAlphaRGB (0, g.lcdH - 9, g.lcdW, 9) alpha 80%, color #0e110c
  // draws i/IMG_GUI child 12 at (g.lcdW - 2, g.lcdH - 1), anchor 0x24
  draws.push({ kind: 'rect', x: 0, y: g.lcdH - 9, w: g.lcdW, h: 9, color: '#0e110c', alphaPct: 80 });
  draws.push({ kind: 'image', bank: 'GUI', child: 12, x: g.lcdW - 2, y: g.lcdH - 1, anchor: 0x24 });
  return { kind: 'rop2-select', sel, closePhase, boxX: g.boxX, boxY: g.boxY, draws };
}

/** EventMgr_Render @0x3fc08 calls GameMenu_drawClrMenu @0x47304 unconditionally
 *  after EventMgr_drawSelect @0x3d8fc, including on the phase-8 retirement frame
 *  where drawSelect closes the popup (@0x3d918..0x3d920 -> closeEvtPopup @0x3dc68)
 *  without drawing backdrop, timer, or rows. */
export function describeRoP2SelectClrMenu({ lcdW = 240, lcdH = 400 } = {}) {
  const w = Number.isInteger(lcdW) && lcdW > 0 ? lcdW : 240;
  const h = Number.isInteger(lcdH) && lcdH > 0 ? lcdH : 400;
  return {
    kind: 'rop2-select-clr',
    closePhase: ROP2_SELECT.close.closeAt,
    draws: [
      { kind: 'rect', x: 0, y: h - 9, w, h: 9, color: '#0e110c', alphaPct: 80 },
      { kind: 'image', bank: 'GUI', child: 12, x: w - 2, y: h - 1, anchor: 0x24 },
    ],
  };
}

/* --------------------------------------------------------------- validate */

/** Fail closed on a malformed art binding (missing STIMER raster / short
 *  strip / zero-size) — never paints silently. */
export function validateRoP2SelectAssets(ops, assets = {}) {
  const missing = [];
  const usesTimer = ops.draws.some((d) => d.kind === 'strip-cell');
  if (usesTimer) {
    const bank = assets.banks?.STIMER;
    const img = Array.isArray(bank) ? bank[0] : bank;
    if (!img) missing.push('bank STIMER (i/IMG_STIMER)');
    else {
      const t = ROP2_SELECT.timer;
      if (img.width !== t.width || img.height !== t.height) missing.push(`STIMER ${img.width}x${img.height} != ${t.width}x${t.height}`);
      if (img.width % t.cells !== 0) missing.push(`STIMER width ${img.width} not divisible by ${t.cells} cells`);
      else if (img.width / t.cells !== t.frameWidth) missing.push(`STIMER frameWidth ${img.width / t.cells} != ${t.frameWidth}`);
    }
  }
  for (const d of ops.draws) {
    if (d.kind === 'text' && (typeof d.text !== 'string' || d.text.length === 0)) missing.push(`empty row label at (${d.x},${d.y})`);
    if (d.kind === 'strip-cell' && d.srcX + d.w > ROP2_SELECT.timer.width) missing.push(`strip-cell srcX ${d.srcX} past strip`);
  }
  const usesGui = ops.draws.some((d) => d.kind === 'image' && d.bank === 'GUI');
  if (usesGui && assets.banks?.GUI) {
    const bank = assets.banks.GUI;
    const img = Array.isArray(bank) ? bank[12] : null;
    if (img && !(img.width > 0 && img.height > 0)) missing.push('bank GUI[12] zero-size');
  }
  if (missing.length) throw new Error(`rop2 select art unavailable: ${missing.join(', ')}`);
  return true;
}

/* ------------------------------------------------------------------ paint */

/** Execute a select plan on a 2D context (drawn ON TOP of the room/dialogue
 *  layers — the host owns the stacking, see select.md step 15). */
export function paintRoP2SelectPlan(ctx, ops, assets = {}) {
  validateRoP2SelectAssets(ops, assets);
  ctx.save();
  const audit = [];
  for (const d of ops.draws) {
    switch (d.kind) {
      case 'rect': {
        // PERCENT rects reach DM_FillRectAlphaRGB @0x33d14 (backdrop, timer
        // pill/underline, unselected rows); the timer bar is the opaque
        // DM_FillRectRGB — both 565-exact.
        if (d.alphaPct === undefined) dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.color);
        else {
          alphaFraction(d, 'EventMgr_drawSelect @0x3da60 mov ip,#0x50');
          dmFillRectAlphaRGB(ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.color);
        }
        audit.push({ kind: 'rect', x: d.x, y: d.y, w: d.w, h: d.h });
        break;
      }
      case 'select-frame': {
        alphaFraction(d, 'MenuFrame_drawSelRectColor @0x62d48'); // PERCENT — sel body/edges forward to DM_FillRectAlphaRGB @0x33d14
        const [x, y] = applyAnchor(d.x, d.y, d.w, d.h, 9); // align 9 = top-left (drawSelRectColor 0x62d50)
        // body (x+3, y, w-6, h) 0x62da8 + edges 0x62dcc..0x62e38, 565-exact
        // (`body` overrides the green only on altFlag close phases — @0x3a6d4).
        rop2MenuFrameSelRectColor(ctx, x, y, d.w, d.h, 0, d.body ?? ROP2_SELECT.rowColors.selectedBody, ROP2_SELECT.rowColors.selectedEdges, d.alphaPct);
        audit.push({ kind: 'select-frame', x, y, w: d.w, h: d.h });
        break;
      }
      case 'strip-cell': {
        const img = assets.banks.STIMER[0] ?? assets.banks.STIMER;
        ctx.drawImage(img, d.srcX, 0, d.w, d.h, Math.round(d.x), Math.round(d.y), d.w, d.h); // GM_DrawEffectClip plain 100/100/255 blit
        audit.push({ kind: 'strip-cell', srcX: d.srcX, x: d.x, y: d.y });
        break;
      }
      case 'text': {
        const font = assets.font;
        if (font?.layout && font?.drawPage) {
          const laid = font.layout(d.text, { font: font.font, width: d.width, maxLines: 99, lineHeight: 16, defaultColor: d.color });
          const page = laid?.pages?.[0];
          if (page) font.drawPage(ctx, font.font, page, d.x, d.y, { lineHeight: 16 }); // HF_DrawText2 line advance = HEIGHT_HAN+5 = 16
        } else {
          ctx.fillStyle = d.color;
          ctx.textBaseline = 'top';
          ctx.fillText(d.text, d.x, d.y);
        }
        audit.push({ kind: 'text', x: d.x, y: d.y, text: d.text });
        break;
      }
      case 'image': {
        const bank = assets.banks?.[d.bank];
        const img = Array.isArray(bank) ? bank[d.child] : (d.child === undefined ? bank : null);
        if (img) {
          const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor ?? 9);
          ctx.drawImage(img, Math.round(x), Math.round(y));
          audit.push({ kind: 'image', bank: d.bank, child: d.child, x: Math.round(x), y: Math.round(y) });
        }
        break;
      }
      default:
        throw new Error(`rop2 select paint: unknown op ${d.kind}`);
    }
  }
  ctx.restore();
  return { kind: ops.kind, audit };
}
