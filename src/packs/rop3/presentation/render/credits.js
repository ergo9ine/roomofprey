// @ts-check
/* GAME-PACK 3 (RoP3) STAFF ROLL (credits) — ~95% BIT-IDENTICAL to
 *  src/render/rop2/credits.js. The scroll model, the 3/15 step + one-frame
 *  impulse + reset, the +5 fast progress, bandHeight = floor(H/15) = 26, the
 *  band Ys/alphas, white 0x00FFFFFF, centred mode-1 at x=120 w=240, and the
 *  threshold formula are all identical. RoP3 changes ONLY:
 *    - text slot 5 -> 7                 (EventMgr_loadStaff @0x4637c)
 *    - em offsets 0x4b4..0x4bc -> 0x5c9..0x5d2
 *    - t/T_S payload 493 B -> 838 B (831 CP949 bytes @entry 0)
 *    - HEIGHT_HAN read from the byte global @0xbce8c (still 11) instead of the
 *      RoP2 literal.
 *
 *  Native sources (`.analysis/rop3/spec-port/shell-surfaces.md` step 15 /
 *  _unk-anchor-gameover.md §6): EventMgr_loadStaff @0x4637c, _drawStaff @0x46150,
 *  _keyStaff @0x41858, _freeStaff @0x46120. Active flag em+0x5c9; normalStep
 *  em+0x5ca=3; fastStep em+0x5cb=15; currentStep em+0x5cc=3; scrollY em+0x5ce
 *  (u16)=400; threshold em+0x5d0 (u16); progress em+0x5d2 (u16)=0. keyStaff sets
 *  currentStep:=fastStep for EXACTLY ONE frame (drawStaff resets it to 3). The
 *  roll BLOCKS the interpreter (tickMovie slot 30 spins while em[0x5c9]!=0) —
 *  modelled by the `done`/free flag the host pumps on.
 */

import { rope3LineCount } from './text.js';
import { ROP3_SCREEN } from '../../domain/data/touch-layout.js';
import { rop3Css565, dmFillRectAlphaRGB } from './prim565.js';
import { applyRoP3Patch } from '../../domain/patches/policy.js';

/** _lcdG metrics (same as every RoP3 surface). */
export const ROP3_CREDITS_LCD = Object.freeze({
  W: 240, H: 400, CX: 120, CY: 200,
});

/* The single staff record (EventMgr_loadStaff @0x4637c). */
export const ROP3_CREDITS_ART = Object.freeze({
  textBank: 't/T_S', // manifest record 1402, 838 bytes
  textSlot: 7, // RoP3 slot 7 (RoP2 used 5)
  entry: 0, // Text_getText(7,0) — t/T_S has EXACTLY one entry
  nativeBytes: 831, // the CP949 payload at byteOffset 6 (838 - header)
  markup: Object.freeze({ lineBreak: ';', headingColor: '|', resetColor: '&' }),
});

/** em field offsets the host owns (RoP3 renumbering of RoP2's 0x4b4..0x4bc). */
export const ROP3_CREDITS_EM = Object.freeze({
  active: 0x5c9, normalStep: 0x5ca, fastStep: 0x5cb, currentStep: 0x5cc,
  scrollY: 0x5ce, threshold: 0x5d0, progress: 0x5d2,
});

/** Frozen scroll/timing (identical to RoP2; HEIGHT_HAN is the global byte). */
export const ROP3_CREDITS_TIMING = Object.freeze({
  scrollY0: ROP3_SCREEN.H, // em+0x5ce = _lcdG[0x4e] = 400
  normalStep: 3, // em+0x5ca and initial em+0x5cc
  fastStep: 15, // em+0x5cb
  fastProgressBonus: 5, // progress += 15/3 on a fast frame
  heightHanGlobal: 0xbce8c, // HEIGHT_HAN byte global @0xbce8c (value 11)
  heightHan: 11, // HF_Initialize 6th arg — still 11, now read from the global
  lineStride: 16, // HEIGHT_HAN(11) + 5 = 16 (EventMgr_drawStaff 0x46274 -> HF_DrawTextAnchorH2 0x68284..0x68294)
  textX: 120, textWidth: 240,
  textColor: '#ffffff',
  bandHeight: ROP3_SCREEN.H / 15 | 0, // 26 (fp = _lcdG[0x4e]/15)
  bandTopYs: Object.freeze([0, 26, 52, 78]),
  bandTopAlphas: Object.freeze([100, 90, 80, 70]),
  bandBottomYs: Object.freeze([296, 322, 348, 374]), // H - 4*26 + {0,26,52,78}
  bandBottomAlphas: Object.freeze([50, 60, 70, 80]), // (-106 - topAlpha) & 0xFF == 150 - topAlpha
  bandColor: '#000000',
  u16Fields: true,
});

const u16 = (/** @type {any} */ v) => v & 0xffff;
const s16 = (/** @type {any} */ v) => ((v & 0xffff) << 16) >> 16;

function require(/** @type {any} */ cond, /** @type {any} */ msg) { if (!cond) throw new Error(`rop3 credits: ${msg}`); }

/** floor((HEIGHT_HAN*L + H + 5*(L-1)) / 3) === floor((16L + 395)/3) for
 *  HEIGHT_HAN=11, H=400. RoP3 keeps the formula; only the inputs' global moved. */
export function rop3CreditsThreshold(/** @type {any} */ lineCount, /** @type {any} */ { heightHan = ROP3_CREDITS_TIMING.heightHan, H = ROP3_CREDITS_LCD.H } = {}) {
  if (!Number.isInteger(lineCount) || lineCount < 1) throw new RangeError(`rop3 credits: bad line count ${lineCount}`);
  return Math.floor((heightHan * lineCount + H + 5 * (lineCount - 1)) / 3);
}

/** loadStaff(0x4637c). `text` = the exact t/T_S entry 0 the host supplies (no
 *  I/O here); `heightHan` optional override to prove the global is read. */
export function createRoP3CreditsState(/** @type {any} */ { text, lineCount, heightHan = ROP3_CREDITS_TIMING.heightHan } = {}) {
  require(typeof text === 'string' && text.length > 0, 'host must supply the exact t/T_S entry 0 string (no I/O here)');
  const t = ROP3_CREDITS_TIMING;
  const L = Number.isInteger(lineCount) ? lineCount : rope3LineCount(text, t.textWidth);
  return {
    active: 1, // em+0x5c9
    text,
    lineCount: L,
    scrollY: u16(t.scrollY0), // em+0x5ce
    step: t.normalStep, // em+0x5cc
    fastStep: t.fastStep, // em+0x5cb
    normalStep: t.normalStep, // em+0x5ca
    heightHan, // HF global @0xbce8c
    progress: 0, // em+0x5d2
    threshold: rop3CreditsThreshold(L, { heightHan }), // em+0x5d0
    frame: 0,
    done: false, // freeStaff ran -> unblocks interpreter (tickMovie slot 30)
  };
}

/** drawStaff(0x46150) bookkeeping half: scrollY -= step; fast -> step=normal +
 *  progress += 5, else progress += 1; free when (s16)progress >= (s16)threshold. */
export function stepRoP3Credits(/** @type {any} */ prev) {
  if (prev.done) return { state: prev, events: [] };
  const state = { ...prev };
  /** @type {any[]} */ const events = [];
  state.scrollY = u16(state.scrollY - state.step);
  if (state.step === state.fastStep) {
    state.step = state.normalStep;
    state.progress = u16(state.progress + ROP3_CREDITS_TIMING.fastProgressBonus);
  } else {
    state.progress = u16(state.progress + 1);
  }
  state.frame += 1;
  if (s16(state.progress) >= s16(state.threshold)) {
    state.done = true;
    state.active = 0;
    events.push('free');
  }
  return { state, events };
}

/** keyStaff(0x41858): currentStep := fastStep for EXACTLY one frame.
 * @param {any} prev
 */
export function roP3CreditsKeyPress(prev) {
  if (prev.done) return { state: prev, accepted: false };
  return { state: { ...prev, step: prev.fastStep }, accepted: true };
}

/** Deterministic state at absolute frame index (0 = first drawn frame, whose y
 *  is already 400-3=397). `keyFrames`: frame indices delivered BEFORE the step. */
export function rop3CreditsStateAt(/** @type {any} */ { text, lineCount, heightHan }, /** @type {any} */ frame, /** @type {any} */ keyFrames = []) {
  require(Number.isInteger(frame) && frame >= 0, `bad frame ${frame}`);
  let state = createRoP3CreditsState({ text, lineCount, heightHan });
  const keys = new Set(keyFrames);
  for (let k = 0; k <= frame && !state.done; k += 1) {
    if (keys.has(k)) state = roP3CreditsKeyPress(state).state;
    state = stepRoP3Credits(state).state;
  }
  return state;
}

/** Ordered ops for the frame the state renders — drawStaff order: black fill ->
 *  centred white roll at s16(scrollY) -> 8 bands TOP/BOTTOM interleaved. */
export function describeRoP3CreditsDraw(/** @type {any} */ state, /** @type {any} */ opts = {}) {
  require(state && typeof state === 'object' && Number.isInteger(state.scrollY), 'not a rop3 credits state');
  const t = ROP3_CREDITS_TIMING;
  const patchedBottom = applyRoP3Patch(opts?.policy ?? state?.policy ?? null, 'ROP3-B30', 'credits:bottomBands70To100', {});
  const bottomAlphas = patchedBottom ? t.bandTopAlphas.slice().reverse() : t.bandBottomAlphas;
  /** @type {any[]} */ const draws = [{ kind: 'fill', x: 0, y: 0, w: ROP3_CREDITS_LCD.W, h: ROP3_CREDITS_LCD.H, color: '#000000' }];
  draws.push({
    kind: 'roll-text', x: t.textX, y: s16(state.scrollY), width: t.textWidth,
    text: state.text, color: t.textColor, align: 'center', lineStride: t.lineStride,
  });
  for (let i = 0; i < 4; i += 1) {
    draws.push({ kind: 'band', x: 0, y: t.bandTopYs[i], w: ROP3_CREDITS_LCD.W, h: t.bandHeight, color: t.bandColor, alphaPct: t.bandTopAlphas[i] });
    draws.push({ kind: 'band', x: 0, y: t.bandBottomYs[i], w: ROP3_CREDITS_LCD.W, h: t.bandHeight, color: t.bandColor, alphaPct: bottomAlphas[i] });
  }
  return {
    kind: 'rop3-native-credits', frame: state.frame, scrollY: s16(state.scrollY),
    progress: state.progress, threshold: state.threshold, lineCount: state.lineCount,
    step: state.step, heightHan: state.heightHan, done: !!state.done, draws,
  };
}

/* The roll-text checks of validateRoP3CreditsAssets for one op. */
function validateCreditsRollOp(/** @type {any} */ d, /** @type {any} */ assets, /** @type {any} */ missing, /** @type {any} */ problems) {
  if (typeof d.text !== 'string' || d.text.length === 0) problems.push('roll text must be the host t/T_S string');
  if (d.width !== ROP3_CREDITS_TIMING.textWidth) problems.push(`roll width ${d.width} != 240`);
  if (d.align !== 'center') problems.push('roll text must be HF centred (mode 1)');
  if (!assets.font?.font || typeof assets.font.layout !== 'function' || typeof assets.font.drawPage !== 'function') {
    missing.push('hf-font {font, layout, drawPage}');
  }
}

/* The band checks of validateRoP3CreditsAssets for one op. */
function validateCreditsBandOp(/** @type {any} */ d, /** @type {any} */ problems) {
  if (d.h !== ROP3_CREDITS_TIMING.bandHeight) problems.push(`band height ${d.h} != 26`);
  if (!(Number.isInteger(d.alphaPct) && d.alphaPct >= 0 && d.alphaPct <= 100)) problems.push(`band alpha ${d.alphaPct} not a PERCENT 0..100`);
}

/** Fail closed: validate the plan + a required HF font before any canvas write. */
export function validateRoP3CreditsAssets(/** @type {any} */ plan, /** @type {any} */ assets = {}) {
  require(plan && plan.kind === 'rop3-native-credits' && Array.isArray(plan.draws), 'not a rop3 credits plan');
  /** @type {any[]} */ const missing = [];
  /** @type {any[]} */ const problems = [];
  let sawText = false;
  let bands = 0;
  for (const d of plan.draws) {
    if (d.kind === 'roll-text') {
      sawText = true;
      validateCreditsRollOp(d, assets, missing, problems);
    } else if (d.kind === 'band') {
      bands += 1;
      validateCreditsBandOp(d, problems);
    } else if (d.kind !== 'fill') problems.push(`unknown op ${d.kind}`);
  }
  if (!sawText) problems.push('credits plan needs its roll text op');
  if (bands !== 8) problems.push(`credits plan needs 8 bands, got ${bands}`);
  if (Number.isInteger(plan.threshold) && plan.threshold !== rop3CreditsThreshold(plan.lineCount, { heightHan: plan.heightHan })) {
    problems.push(`threshold ${plan.threshold} != floor(((${plan.heightHan})*L+400+5*(L-1))/3)`);
  }
  if (missing.length || problems.length) throw new Error(`rop3 credits plan invalid: ${[...missing, ...problems].join('; ')}`);
  return true;
}

/** Paint a frozen plan (validation precedes every canvas write). */
export function paintRoP3CreditsPlan(/** @type {any} */ ctx, /** @type {any} */ plan, /** @type {any} */ assets = {}) {
  validateRoP3CreditsAssets(plan, assets);
  const audit = { kind: plan.kind, frame: plan.frame, scrollY: plan.scrollY, lines: 0, bands: 0 };
  ctx.save();
  for (const d of plan.draws) {
    if (d.kind === 'fill') { ctx.globalAlpha = 1; ctx.fillStyle = d.color; ctx.fillRect(d.x, d.y, d.w, d.h); continue; }
    if (d.kind === 'roll-text') {
      const { font, layout, drawPage } = assets.font;
      const laid = layout(d.text, { font, width: d.width, maxLines: 999, lineHeight: d.lineStride, defaultColor: rop3Css565(d.color) });
      const lines = laid.pages[0].lines;
      if (lines.length !== plan.lineCount) throw new Error(`rop3 credits paint: layout ${lines.length} lines != state ${plan.lineCount}`);
      const originX = d.x - (d.width >> 1);
      for (let li = 0; li < lines.length; li += 1) {
        const line = lines[li];
        const off = line.width >= d.width ? 0 : ((d.width - line.width) >> 1);
        drawPage(ctx, font, { lines: [{ ...line, lineIndex: 0 }] }, originX + off, d.y + li * d.lineStride, { lineHeight: d.lineStride });
      }
      audit.lines = lines.length;
      continue;
    }
    if (d.kind === 'band') {
      dmFillRectAlphaRGB(ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.color);
      audit.bands += 1;
    }
  }
  ctx.restore();
  return audit;
}

export { rope3LineCount };
