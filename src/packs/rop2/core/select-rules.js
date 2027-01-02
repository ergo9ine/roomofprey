// @ts-check
/** RoP2 op64/65 SELECT-RULES — the frozen box/row table and the
 *  countdown VALUE rule. Pure core data/math: owns no clock, no state, no
 *  paint. Moved verbatim out of `render/select.js` so core consumers (vm.js)
 *  import rules without reaching into render. Spec:
 *  .analysis/rop2/spec-port/select.md (every value cited to
 *  assets/guest/libroomofprey2.arm32).
 */
import { LOGICAL_WIDTH, LOGICAL_HEIGHT } from '../../../resources/maps.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from './patches/policy.js';

/**
 * @typedef {ReturnType<typeof resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {{ x: (lcdW?: number) => number, w: number, textInsetX: number, textInsetY: number, wrapWidth: number, rowGap: number, heightHan: number, lineHeight: number, backdropColor: string, backdropAlphaPct: number, contentH: (totalLines: number, rowCount: number) => number, boxHDraw: (totalLines: number, rowCount: number) => number, boxY: (showY: number, contentH: number, lcdH?: number) => number }} Rop2SelectBox
 * @typedef {{ box: Rop2SelectBox, ops: Record<number, { tokens: number, rows: number }>, rowColors: { selectedBody: string, selectedAltBody: string, selectedEdges: string, unselectedBody: string, textSelected: string, textUnselected: string, selectedAlphaPct: number, unselectedAlphaPct: number }, twoTap: { rule: string, move: string, confirm: string }, backZones: ReadonlyArray<{ x?: number, dx?: number, dy: number, w?: number, fullWidth?: boolean, h: number }>, timer: { record: string, width: number, height: number, cells: number, frameWidth: number, unitCell: number, gate: string, msPerSec: number, pill: { dx: number, w: number, h: number, color: string, alphaPct: number }, underline: { dx: number, dy: number, w: number, h: number, color: string, alphaPct: number }, digitsDx: number, digitDx: readonly number[], digitYDy: number, bar: { dx: number, dy: number, w: number, h: number, bg: string, fill: string }, displaySeconds: string }, close: { altFlags: readonly number[], selectedAlpha: readonly number[], unselectedAlpha: readonly number[], everyOtherFrame: boolean, closeAt: number, timeoutStartsAt: number } }} Rop2Select
 */

/** THE frozen select table — single source of truth for every consumer.
 *  DEVICE VALUES ARE NEVER BAKED: every _lcdG-derived coordinate is a
 *  function of the LIVE device words (lcdW/lcdH/CX) — the callers read them
 *  off the device canvas (DM_Initialize 0x37de8 stores W at _lcdG[0x4c], H
 *  at [0x4e], CX=W>>1 at [0x48], CY=H>>1 at [0x4a]). 39/141/69/77/94/70/…
 *  are the 240-wide values; on a 320-wide phone every one of them moves.
 */
/**
 * @param {number} totalLines
 * @param {number} rowCount
 * @returns {number}
 */
const selectContentH = (totalLines, rowCount) => 16 * totalLines + 11 * rowCount - 20;

/**
 * @param {number} totalLines
 * @param {number} rowCount
 * @returns {number}
 */
const selectBoxHDraw = (totalLines, rowCount) => 16 * totalLines + 5 * rowCount + 5;

/**
 * @param {number} showY
 * @param {number} contentH
 * @param {number} [lcdH]
 * @returns {number}
 */
const selectBoxY = (showY, contentH, lcdH = LOGICAL_HEIGHT) => showY + (((lcdH - 74 - showY) - contentH) >> 1);

/** @type {Rop2Select} */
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
    contentH: selectContentH, // 0x3c750-0x3c790
    boxHDraw: selectBoxHDraw, // 0x3da0c-0x3da40
    boxY: selectBoxY, // 0x3c7d4-0x3c7f4 (arithmetic >>1; _lcdG[0x4e]-0x4a)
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

/**
 * @param {number} v value to validate
 * @param {string} what field label for the error message
 * @param {number} [min] inclusive lower bound
 * @param {number} [max] inclusive upper bound
 * @returns {number} the validated integer
 */
function requireInt(v, what, min = -Infinity, max = Infinity) {
  if (!Number.isInteger(v) || v < min || v > max) throw new RangeError(`rop2 select: ${what} = ${v}`);
  return v;
}

/** The countdown VALUE the native presents (EventMgr_drawSTimer
 *  0x3d77c-0x3d884 + forced-zero 0x3d520): remaining = limit - elapsed;
 *  displaySeconds = remaining<=0 ? 0 : floor(remaining % 3600000 % 60000 /
 *  1000). expired (=> OK commit, 0x3d728) when displaySeconds <= 0 and no
 *  answer landed yet. 15 s commits past 14000 ms elapsed, NOT at 15000.
 * @param {number} totalSec countdown limit in seconds (integer >= 1)
 * @param {number} elapsedMs elapsed milliseconds (finite)
 * @param {{ policy?: Rop2Policy } | null} [opts] optional patch policy
 * @returns {{ remaining: number, displaySeconds: number, expired: boolean }} countdown value
 */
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
