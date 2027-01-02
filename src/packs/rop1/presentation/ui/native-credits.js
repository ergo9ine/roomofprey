// @ts-check
/** Isolated native credits presentation controller (kind2 -> loader10).
 *
 * Contract: `.analysis/opencode/native-gameover-presentation-contract.md`
 * (credits section) plus `GameOver_StepLoad/StepDraw/StepKeyPress/
 * StepRelease` in `native-menu-family-a-original-disassembly.txt` and
 * `linked-text-color-native-contract.md` (t/_T_S group6, two entries).
 *
 * The controller owns ONLY staged bitmap-roll presentation. It never
 * touches app.js, VM, saves, profiles, audio elements, or HTML panels.
 * Completion is reported once as `{ creditsComplete: true }`; the host
 * later performs the existing menu return (loader5). BGM7 is emitted as
 * an explicit host intent; this module never starts global playback.
 *
 * Native boundaries:
 * - Bank t/_T_S group6 id0 (roll) + id1 (`THE END`); t/_T_L is menu text.
 * - phase0 y=400 step3/15 counter0. The APK completion is the live counter
 *   against floor((400+11*lineCount)/3) where lineCount is
 *   HF_GetLineCount(text0,1000,240) in the printable extent domain
 *   (explicit `;` forces a line; ASCII/icons pen+6, Korean pen+10 must
 *   fit width; colors zero-width). That 11 is a threshold multiplier,
 *   NOT the H2 glyph row stride. Actual HF_DrawTextAnchorH2 adds 15 on
 *   newlines/wrap at 0x4874c,0x4899c,0x489dc,0x48a8c,0x48d6c, so rows
 *   render 15px apart with centered 7/11 advances.
 *   GameOver_StepDraw decrements y BEFORE drawing (`rsb r6, r2, r6`
 *   at 0x3dfb8: y -= step, stored at 0x3dfc0, drawn at 0x3e054), and the
 *   phase0 -> 1 switch fires when the counter reaches the threshold
 *   (`ldrsb counter [r7,#8]` vs `ldrsh threshold [r7,#0xa]`, `cmp` +
 *   `bge` at 0x3e0f4..0x3e100, i.e. counter >= threshold, non-strict, after
 *   the draw): for the real 55-line roll that is counter >= 335, with roll
 *   text still on screen (y = 400-335*3 = -605, last row top 205). That
 *   short roll is the original's own bug: the 11px-per-line formula does
 *   not match the 15px row pitch. Approved ROP1-B229 (S17-V01) keeps the
 *   ROP1-B07 deterministic 55-line count and exits at the row-pitch
 *   boundary y+(lineCount-1)*15+11<=0 instead (407 ticks for 55 lines),
 *   so the live `threshold` below is 407, not the APK's 335.
 * - The last drawn phase0 roll frame is returned as the display `next`
 *   with drew:true while the same StepDraw call already applies the
 *   post-draw phase-0 -> 1 switch (GameOver_StepDraw 0x3dfb8 decrements
 *   before drawing; completion 0x3e0f4..0x3e100 / 0x3e180..0x3e1a4 sets
 *   phase=1, y=H, threshold=(H+9)/3, counter=0 after the draw): no y=400
 *   phase-1 frame is ever painted and the following step draws THE END
 *   at y=397.
 * - Each draw clears black, sets text RGB200, y-=step. Nonzero phases
 *   clamp y at center200. Text0 while phase0, text1 otherwise.
 * - Counter +1 at normal step; accelerated step +5 then step resets 3.
 *   Every key sets step15 (per-frame impulse, never permanent turbo).
 * - At phase0 threshold: phase1 starts y400/counter0/threshold136
 *   (floor((400+9)/3)). Only phase1 at y==200 acks into phase2
 *   (counter0/threshold10); before center a key only accelerates. Approved
 *   ROP1-B291 (S17-01): the APK stores p[6]=p[5]=15 at 0x3de88 BEFORE the
 *   phase test and leaves p[6]=15 through the phase1->2 switch
 *   (0x3dea8..0x3debc), so the first phase-2 draw jumps counter +5
 *   (0x3dfd8..0x3e004); the port stores step NORMAL_STEP (3) on the
 *   acknowledging press so the fade runs counters 1..10 over 10 frames.
 * - Phase2 fade uses counter*250/10; release at counter==10, once.
 * - Four top/bottom black alpha bands after text use height
 *   floor(H/15)=26 at H400 (raw loop arithmetic).
 * - Absolute wall-clock fps is unproven; the host drives one step() per
 *   native frame at its own cadence (recorded, never timed here). GO and
 *   credits setters/loaders do not write FPS: normal GameFrame/default
 *   map load sets defaultFPS and GO/credits inherit it, so host
 *   `gameTickMs` is the correct starting interval. Native AfterPaint
 *   waits the remaining period with a minimum 30ms; wall-clock identical
 *   processing is not claimed. This component runs no private timer and
 *   guesses no default 20/50ms.
 */

import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';
import { getLinkedText } from '../../../../resources/linked-text.js';

export const LOGICAL_WIDTH = 240;
export const LOGICAL_HEIGHT = 400;
export const SCREEN_CENTER_Y = 200;
export const CREDITS_BANK = 'credits';
export const CREDITS_ROLL_ID = 0;
export const CREDITS_END_ID = 1;

/** Original BGM clip for the credits roll (host owns playback). */
export const CREDITS_BGM_ID = 7;
/** Host intent requesting that clip (emitted, never played here). */
export function creditsBgmIntent() {
  return Object.freeze({ type: 'play-bgm', bgm: CREDITS_BGM_ID });
}

export const PHASE0_Y0 = 400;
export const NORMAL_STEP = 3;
export const FAST_STEP = 15;
export const PHASE1_THRESHOLD = Math.floor((400 + 9) / 3);
export const PHASE2_THRESHOLD = 10;
export const TEXT_RGB = 200;
export const FADE_NUMERATOR = 250;
export const CREDITS_LINE_WIDTH = 240;
export const CREDITS_LINE_MAX = 1000;
/** Native H2 glyph row stride: 15px (see 0x4874c,0x4899c,0x489dc,0x48a8c,0x48d6c). */
export const CREDITS_ROW_STRIDE = 15;
/** Last-row viewport clearance: final row top + 11 must be <= 0. */
export const CREDITS_GLYPH_CLEARANCE = 11;

/** Black alpha band height: floor(H/15) (26 at H400). */
export function creditsBandHeight(/** @type {any} */ height = LOGICAL_HEIGHT) {
  if (!Number.isInteger(height) || height < 1) {
    throw new RangeError(`native-credits: height must be >= 1, got ${String(height)}`);
  }
  return Math.floor(height / 15);
}

/** Phase2 fade numerator: counter*250/10 (counter 0..10). */
export function creditsFadeForCounter(/** @type {any} */ counter) {
  if (!Number.isInteger(counter) || counter < 0 || counter > PHASE2_THRESHOLD) {
    throw new RangeError(`native-credits: fade counter 0..10 required, got ${String(counter)}`);
  }
  return Math.floor((counter * FADE_NUMERATOR) / PHASE2_THRESHOLD);
}

const COLOR_CONTROLS = new Set(['&', '|', '{', '}', '$', '\\']);

function isAscii(/** @type {any} */ ch) {
  const code = ch.codePointAt(0);
  return code >= 32 && code <= 126;
}

function creditsCharExtent(/** @type {any} */ ch) {
  return isAscii(ch) ? { extent: 6, advance: 7 } : { extent: 10, advance: 11 };
}

/**
 * Native printable line count (HF_GetLineCount domain): explicit `;`
 * forces a line; wraps use the inclusive occupied extent (ASCII pen+6,
 * Korean pen+10 must fit width); color controls are zero-width and
 * `a`..`i` are NOT icons here (credits draw plain linked text, never
 * the dialogue icon domain). Returns the line count (>=1).
 */
export function creditsLineCount(/** @type {any} */ text, /** @type {any} */ width = CREDITS_LINE_WIDTH) {
  if (typeof text !== 'string') throw new TypeError('native-credits: text must be a string');
  if (!Number.isInteger(width) || width < 1) throw new RangeError('native-credits: width must be >= 1');
  let lines = 0;
  let pen = 0;
  let hasDrawable = false;
  const commit = () => { lines += 1; pen = 0; hasDrawable = false; };
  let t = 0;
  const chars = [...text];
  while (t < chars.length) {
    const ch = chars[t];
    if (COLOR_CONTROLS.has(ch)) { t += 1; continue; }
    if (ch === ';') {
      t += 1;
      while (t < chars.length && chars[t] === ' ') t += 1;
      commit();
      continue;
    }
    if (!hasDrawable && ch === ' ') { t += 1; continue; }
    const { extent, advance } = creditsCharExtent(ch);
    if (pen + extent > width && hasDrawable) {
      commit();
      if (ch === ' ') { t += 1; continue; }
      continue;
    }
    pen += advance;
    hasDrawable = true;
    t += 1;
  }
  commit();
  return Math.max(1, lines);
}

/** APK phase0 completion counter: floor((400+11*lineCount)/3) at step 3
 * (GameOver_StepLoad 0x3e238 mov r2,#0xb; 0x3e240 mla r0,r2,r0,r3 with
 * r3=lcdH; 0x3e244 __divsi3 by [obj+4]=3). This is the original's own
 * (short) count over the 1000-byte HF_GetLineCount domain; it is kept for
 * provenance only. The live port exit is phase0ClearThresholdForLineCount
 * (Approved ROP1-B229, S17-V01). */
export function phase0ThresholdForLineCount(/** @type {any} */ lineCount) {
  if (!Number.isInteger(lineCount) || lineCount < 1) {
    throw new RangeError(`native-credits: lineCount must be >= 1, got ${String(lineCount)}`);
  }
  return Math.floor((400 + 11 * lineCount) / 3);
}

/**
 * Approved ROP1-B229 (S17-V01): live phase0 exit counter. The APK exits
 * after floor((400+11*N)/3) ticks although HF_DrawTextAnchorH2 paints rows
 * 15px apart, so it cuts the roll with nine staff rows still on screen for
 * the 55 real lines. The port keeps the ROP1-B07 55-line count and exits
 * only once the last drawn row has left the viewport:
 * y + (lineCount-1)*15 + 11 <= 0, i.e. counter >=
 * ceil((400 + 15*(lineCount-1) + 11) / 3); 407 ticks for 55 lines. The
 * native switch comparison stays non-strict (counter >= threshold, bge
 * at 0x3e100) after the draw, so the counter-407 frame is the last roll draw.
 */
// Approved ROP1-B229 (S17-V01): APK cuts the 55-line roll at 335 ticks with nine staff rows on screen; the port exits at 407 ticks once the last 15px row has cleared the top.
export function phase0ClearThresholdForLineCount(/** @type {any} */ lineCount, /** @type {any} */ policy = null) {
  if (!Number.isInteger(lineCount) || lineCount < 1) {
    throw new RangeError(`native-credits: lineCount must be >= 1, got ${String(lineCount)}`);
  }
  const active = policy ?? getActivePatchPolicy();
  const nativeThreshold = phase0ThresholdForLineCount(lineCount);
  if (!active.isEnabled('ROP1-B229')) return nativeThreshold;
  const clearThreshold = Math.ceil((PHASE0_Y0 - creditsRollEndYForLineCount(lineCount)) / NORMAL_STEP);
  if (clearThreshold !== nativeThreshold) {
    active.patchFired({
      id: 'ROP1-B229',
      site: 'nativeCredits.phase0ClearThreshold',
      detail: { lineCount, nativeThreshold, patchedThreshold: clearThreshold },
    });
  }
  return clearThreshold;
}

/**
 * Approved ROP1-B07 native arm: GameOver_StepLoad 0x3e1b8 passes the fixed
 * 1000-byte HF_GetLineCount window from the roll text start. Only the
 * contiguous linked-text record is observable in the port (roll NUL then
 * THE END); the out-of-allocation heap tail is unavailable, so the
 * documented native low case (N=55..56) is reconstructed exactly.
 */
function creditsNativeLineCount(/** @type {any} */ rollText, /** @type {any} */ endText) {
  return creditsLineCount(`${rollText}\u0000${endText}`, CREDITS_LINE_WIDTH);
}

/** B07 policy arm: patched counts the real roll lines, native the 1000-byte window. */
function creditsLineCountForPolicy(/** @type {any} */ rollText, /** @type {any} */ endText, /** @type {any} */ policy) {
  const nativeCount = creditsNativeLineCount(rollText, endText);
  if (!policy.isEnabled('ROP1-B07')) return nativeCount;
  const patchedCount = creditsLineCount(rollText, CREDITS_LINE_WIDTH);
  policy.patchFired({
    id: 'ROP1-B07',
    site: 'nativeCredits.lineCount',
    detail: { nativeCount, patchedCount },
  });
  return patchedCount;
}

/**
 * Approved ROP1-B291 (S17-01): APK leaves step 15 armed through the
 * phase1->2 switch so the first fade jumps +5; the port stores NORMAL_STEP
 * on the ack so the fade runs counters 1..10.
 */
function acknowledgedStep(/** @type {any} */ policy, /** @type {any} */ detail) {
  if (!policy.isEnabled('ROP1-B291')) return FAST_STEP;
  policy.patchFired({ id: 'ROP1-B291', site: 'nativeCredits.pressKey.ackStep', detail });
  return NORMAL_STEP;
}

/**
 * Row-pitch phase0 extent boundary (pure geometry): first y that has fully
 * scrolled the actual source rows through the 400px viewport with 15px row
 * stride, i.e. y+(lineCount-1)*15+11<=0. Returns that y (<= -11). Used by
 * the live phase0 exit through phase0ClearThresholdForLineCount.
 */
export function creditsRollEndYForLineCount(/** @type {any} */ lineCount) {
  if (!Number.isInteger(lineCount) || lineCount < 1) {
    throw new RangeError(`native-credits: lineCount must be >= 1, got ${String(lineCount)}`);
  }
  return -((lineCount - 1) * CREDITS_ROW_STRIDE + CREDITS_GLYPH_CLEARANCE);
}

/** Top y of the last roll row for a given base y. */
export function creditsLastLineY(/** @type {any} */ y, /** @type {any} */ lineCount) {
  if (!Number.isFinite(y)) throw new TypeError('native-credits: y must be finite');
  if (!Number.isInteger(lineCount) || lineCount < 1) {
    throw new RangeError(`native-credits: lineCount must be >= 1, got ${String(lineCount)}`);
  }
  return y + (lineCount - 1) * CREDITS_ROW_STRIDE;
}

/** True once the last actual glyph has cleared the viewport top. */
export function isCreditsRollCleared(/** @type {any} */ y, /** @type {any} */ lineCount) {
  return creditsLastLineY(y, lineCount) + CREDITS_GLYPH_CLEARANCE <= 0;
}

/**
 * Create the isolated credits controller.
 *
 * `linked` is a `loadLinkedText` handle (t/_T_S via the current resource
 * functions); lookups throw on missing banks/entries instead of
 * inventing text. `onComplete({ creditsComplete: true })` fires at most
 * once, and ONLY after the host successfully paints the terminal
 * phase2 counter==10 fade and calls `confirmCreditsPainted`: native
 * `GameOver_StepDraw 0x3e15c..17c` paints the counter10 fade BEFORE
 * `StepRelease`/loader5, so a host that returns to the menu/destroys
 * on an immediate `step()` completion would suppress that final paint.
 * `onBgmIntent` receives the explicit BGM7 intent once at creation when
 * provided. Destroyed/done states never paint (`drew:false`) and never
 * complete.
 */
function creditsBump(/** @type {any} */ ctx) {
  ctx.revision += 1;
  ctx.generation += 1;
}

function creditsSnapshot(/** @type {any} */ ctx, /** @type {any} */ draft) {
  const next = Object.freeze({
    owner: ctx.owner,
    phase: draft.phase,
    y: draft.y,
    counter: draft.counter,
    threshold: draft.threshold,
    step: draft.step,
    lineCount: draft.lineCount,
    done: draft.done,
    revision: draft.revision,
    generation: draft.generation,
  });
  ctx.current = next;
  return next;
}

function creditsIsCurrentPlan(/** @type {any} */ ctx, /** @type {any} */ plan) {
  return Boolean(plan)
    && plan.owner === ctx.owner && plan.revision === ctx.revision && ctx.destroyed !== true;
}

function creditsDestroy(/** @type {any} */ ctx) {
  if (ctx.destroyed) return ctx.current;
  ctx.destroyed = true;
  ctx.awaitingPaint = false;
  ctx.awaitingRevision = -1;
  creditsBump(ctx);
  return creditsSnapshot(ctx, {
    phase: ctx.current.phase,
    y: ctx.current.y,
    counter: ctx.current.counter,
    threshold: ctx.current.threshold,
    step: ctx.current.step,
    lineCount: ctx.current.lineCount,
    done: ctx.current.done,
    revision: ctx.revision,
    generation: ctx.generation,
  });
}

/**
 * Commit the terminal phase2 counter==10 fade AFTER its paint.
 * Call exactly once with the terminal `next` state (or a plan
 * derived from it) AFTER `paintCreditsPlanGuarded` returns
 * `'painted'`. Stale/destroyed/done/failed preparations must NOT
 * call this: it returns `{ completed:false }` and emits nothing
 * unless the supplied identity still matches the live terminal
 * revision. On success it marks `done`, emits `onComplete` once,
 * and returns `{ completed:true }`.
 */
function creditsConfirmPainted(/** @type {any} */ ctx, /** @type {any} */ planOrState = null) {
  if (ctx.destroyed || ctx.done || !ctx.awaitingPaint) return { next: ctx.current, completed: false, changed: false };
  if (!planOrState || typeof planOrState.owner !== 'object') return { next: ctx.current, completed: false, changed: false };
  if (planOrState.owner !== ctx.owner || planOrState.revision !== ctx.awaitingRevision) {
    return { next: ctx.current, completed: false, changed: false };
  }
  if (planOrState.owner !== ctx.current.owner || planOrState.revision !== ctx.current.revision) {
    return { next: ctx.current, completed: false, changed: false };
  }
  ctx.awaitingPaint = false;
  ctx.awaitingRevision = -1;
  creditsBump(ctx);
  ctx.done = true;
  const next = creditsSnapshot(ctx, {
    phase: ctx.current.phase,
    y: ctx.current.y,
    counter: PHASE2_THRESHOLD,
    threshold: ctx.current.threshold,
    step: ctx.current.step,
    lineCount: ctx.current.lineCount,
    done: true,
    revision: ctx.revision,
    generation: ctx.generation,
  });
  let completed = false;
  if (!ctx.emitted && typeof ctx.onComplete === 'function') {
    ctx.emitted = true;
    completed = true;
    ctx.onComplete(Object.freeze({ creditsComplete: true }));
  } else if (!ctx.emitted) {
    ctx.emitted = true;
    completed = true;
  }
  return { next, completed, changed: true };
}

/**
 * Native StepKeyPress (0x3de60): every key sets the one-frame impulse
 * step15 (unless already phase2, which is inert). Only phase1 exactly
 * at center200 acks into phase2 (counter0/threshold10). Before center
 * the key only accelerates. Any-point touch shares this path. Approved
 * ROP1-B291 (S17-01): the APK stores p[6]=p[5]=15 at 0x3de88 BEFORE the
 * phase test and leaves p[6]=15 through the phase1->2 switch
 * (0x3dea8..0x3debc), so the first phase-2 draw jumps counter +5; the
 * port stores NORMAL_STEP on the acknowledging press so the fade runs
 * counters 1..10 (alpha 25..250 over 10 frames).
 */
function creditsPressKey(/** @type {any} */ ctx) {
  if (ctx.destroyed || ctx.done) return { next: ctx.current, intent: null, changed: false };
  if (ctx.current.phase === 2) return { next: ctx.current, intent: null, changed: false };
  const atCenterAck = ctx.current.phase === 1 && ctx.current.y === SCREEN_CENTER_Y;
  creditsBump(ctx);
  const next = creditsSnapshot(ctx, {
    phase: atCenterAck ? 2 : ctx.current.phase,
    y: ctx.current.y,
    counter: atCenterAck ? 0 : ctx.current.counter,
    threshold: atCenterAck ? PHASE2_THRESHOLD : ctx.current.threshold,
    // Approved ROP1-B291 (S17-01): APK leaves step 15 armed through the phase1->2 switch so the first fade jumps +5; the port stores NORMAL_STEP on the ack so the fade runs counters 1..10.
    step: atCenterAck ? acknowledgedStep(ctx.policy, { phase: ctx.current.phase, y: ctx.current.y }) : FAST_STEP,
    lineCount: ctx.current.lineCount,
    done: false,
    revision: ctx.revision,
    generation: ctx.generation,
  });
  return { next, intent: null, changed: true, acked: atCenterAck };
}

function creditsTouch(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new TypeError('native-credits: touch coordinates must be finite');
  }
  return creditsPressKey(ctx);
}

/**
 * Commit exactly one StepDraw frame: y-=step (nonzero phases clamp at
 * center200), counter+1 at normal step or +5 with step reset3 at impulse
 * step, then draw text0/text1 by the entry phase. The native threshold
 * comparison runs AFTER that paint, inside the SAME StepDraw call
 * (0x3e0f4..0x3e100 -> 0x3e180..0x3e1a4). At phase0's threshold this
 * returns the final roll display as `next` with `drew:true`, while the
 * live controller state is already phase1/y400/counter0/threshold136.
 * There is no empty transition tick. The following step draws THE END
 * at y397. Fast impulses advance y and counter proportionally
 * (y = 400-3*counter): with the Approved ROP1-B229 threshold of 407 the
 * 82nd impulse (counter 410) draws the last roll frame, already fully
 * cleared, and leaves the controller in phase1. Reaching
 * phase2 counter==10 does NOT complete here: it returns
 * `{ drew:true, completed:false, pendingComplete:true }` with the
 * terminal fade state to paint; the host paints it and then calls
 * `confirmCreditsPainted` to emit completion. Destroyed/done states
 * return `drew:false` (nothing to repaint). `cadence` is an opaque
 * host frame label (GO/credits inherit defaultFPS; host gameTickMs is
 * the starting interval; AfterPaint minimum 30ms; recorded only,
 * never timed here).
 */
function creditsStep(/** @type {any} */ ctx, /** @type {any} */ cadence = null) {
  if (ctx.destroyed || ctx.done) return { next: ctx.current, drew: false, completed: false, changed: false };
  if (ctx.awaitingPaint) return { next: ctx.current, drew: false, completed: false, changed: false };
  ctx.lastCadence = cadence;
  const draft = {
    phase: ctx.current.phase,
    y: ctx.current.y - ctx.current.step,
    counter: ctx.current.counter,
    threshold: ctx.current.threshold,
    step: ctx.current.step,
    lineCount: ctx.current.lineCount,
    done: false,
    revision: 0,
    generation: 0,
  };
  if (draft.phase !== 0 && draft.y < SCREEN_CENTER_Y) draft.y = SCREEN_CENTER_Y;

  if (ctx.current.step === FAST_STEP) {
    draft.counter = ctx.current.counter + 5;
    draft.step = NORMAL_STEP;
  } else {
    draft.counter = ctx.current.counter + 1;
  }

  if (draft.phase === 2 && draft.counter >= PHASE2_THRESHOLD) {
    creditsBump(ctx);
    ctx.awaitingPaint = true;
    ctx.awaitingRevision = ctx.revision;
    const next = creditsSnapshot(ctx, {
      phase: 2, y: draft.y, counter: PHASE2_THRESHOLD, threshold: draft.threshold,
      step: draft.step, lineCount: draft.lineCount, done: false, revision: ctx.revision, generation: ctx.generation,
    });
    return { next, drew: true, completed: false, changed: true, pendingComplete: true };
  }
  creditsBump(ctx);
  // Native GameOver_StepDraw (0x3df28..0x3e1a4): after drawing the last
  // roll frame (counter >= threshold), phase0 switches to phase=1 / y=H /
  // counter=0 / threshold=(H+9)/3 inside the same step, returning the roll
  // frame for display while setting the controller state ready for the next
  // step to draw THE END at y=397.
  if (draft.phase === 0 && draft.counter >= draft.threshold) {
    // The returned roll frame is a display plan too: it carries the same
    // opaque owner identity every snapshot carries (planHeader refuses a
    // state without one).
    const next = Object.freeze({ ...draft, owner: ctx.owner, revision: ctx.revision, generation: ctx.generation });
    creditsSnapshot(ctx, {
      phase: 1,
      y: PHASE0_Y0,
      counter: 0,
      threshold: PHASE1_THRESHOLD,
      step: NORMAL_STEP,
      lineCount: ctx.current.lineCount,
      done: false,
      revision: ctx.revision,
      generation: ctx.generation,
    });
    return { next, drew: true, completed: false, changed: true, pendingComplete: false };
  }
  const next = creditsSnapshot(ctx, { ...draft, revision: ctx.revision, generation: ctx.generation });
  return { next, drew: true, completed: false, changed: true, pendingComplete: false };
}

function createCreditsContext(/** @type {any} */ { onComplete, policy, lineCount, initialThreshold }) {
  const owner = Object.freeze({ kind: 'native-credits-owner' });
  return {
    owner,
    onComplete,
    policy,
    revision: 0,
    generation: 0,
    destroyed: false,
    done: false,
    emitted: false,
    lastCadence: null,
    awaitingPaint: false,
    awaitingRevision: -1,
    lineCount,
    current: Object.freeze({
      owner,
      phase: 0,
      y: PHASE0_Y0,
      counter: 0,
      threshold: initialThreshold,
      step: NORMAL_STEP,
      lineCount,
      done: false,
      revision: 0,
      generation: 0,
    }),
  };
}

export function createNativeCredits(/** @type {any} */ options = {}) {
  const { linked = null, onComplete = null, onBgmIntent = null } = options;
  const effectivePolicy = options.patchPolicy ?? options.policy ?? getActivePatchPolicy();
  if (!linked || typeof linked !== 'object') throw new TypeError('native-credits: linked text handle required');
  if (onComplete !== null && typeof onComplete !== 'function') {
    throw new TypeError('native-credits: onComplete must be a function or null');
  }
  if (onBgmIntent !== null && typeof onBgmIntent !== 'function') {
    throw new TypeError('native-credits: onBgmIntent must be a function or null');
  }
  const text0 = getLinkedText(linked, CREDITS_BANK, CREDITS_ROLL_ID);
  const text1 = getLinkedText(linked, CREDITS_BANK, CREDITS_END_ID);
  if (typeof text0 !== 'string' || text0.length === 0) throw new TypeError('native-credits: roll text missing');
  if (typeof text1 !== 'string' || text1.length === 0) throw new TypeError('native-credits: THE END text missing');

  // Approved ROP1-B07: GameOver_StepLoad counts 1000 bytes into heap memory; the port counts the actual 55 credit lines (335 ticks). The live exit below is Approved ROP1-B229.
  const lineCount = creditsLineCountForPolicy(text0, text1, effectivePolicy);
  // Approved ROP1-B229 (S17-V01): the APK's 11px-per-line formula (335 ticks) cuts the roll with nine staff rows still on screen because HF_DrawTextAnchorH2 paints 15px rows; the port exits at the row-pitch boundary instead (407 ticks for 55 lines, last row cleared).
  const initialThreshold = phase0ClearThresholdForLineCount(lineCount, effectivePolicy);
  const ctx = createCreditsContext({ onComplete, policy: effectivePolicy, lineCount, initialThreshold });

  if (typeof onBgmIntent === 'function') onBgmIntent(creditsBgmIntent());

  return {
    get state() { return ctx.current; },
    get owner() { return ctx.owner; },
    get destroyed() { return ctx.destroyed; },
    get lastCadence() { return ctx.lastCadence; },
    get rollText() { return text0; },
    get endText() { return text1; },
    pressKey: () => creditsPressKey(ctx),
    touch: (/** @type {any} */ x, /** @type {any} */ y) => creditsTouch(ctx, x, y),
    step: (/** @type {any} */ cadence = null) => creditsStep(ctx, cadence),
    confirmCreditsPainted: (/** @type {any} */ planOrState = null) => creditsConfirmPainted(ctx, planOrState),
    isCurrentPlan: (/** @type {any} */ plan) => creditsIsCurrentPlan(ctx, plan),
    paintIdentity: () => ({ owner: ctx.owner, revision: ctx.revision }),
    destroy: () => creditsDestroy(ctx),
  };
}
