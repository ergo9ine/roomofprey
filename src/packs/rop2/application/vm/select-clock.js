// @ts-check
/** Pack 2 VM session select clock and timing. */
import { applyRoP2Patch } from '../../domain/patches/policy.js';

import { ROP2_SELECT, rop2SelectTimerValue } from '../../domain/select-rules.js';
import { PackError } from '../../../../platform/primitives/errors.js';

/*
 * Event-frame advance: this is the port of "one EventMgr_Render frame while
 * the select popup owns the screen" (EventMgr_drawSelect @0x3d8fc →
 * EventMgr_drawSTimer @0x3d484, which TICKS the wall clock AND renders it).
 * The countdown accrues ONLY through here, so acceleration drives it
 * honestly. Rules, all cited in select.md:
 *  - untimed selects (timerTotalSec <= 0) never tick;
 *  - paused (menu open, @0x3d334) or skipping (render returns at
 *    @0x3fb6c before drawSTimer) never accrue;
 *  - expiry = the DISPLAYED seconds reaching 0 (modulo rule via the frozen
 *    rop2SelectTimerValue — 15 s commits after 14001 ms, a 60/120 s limit
 *    also commits at the whole-minute edge), and the commit is EXACTLY the
 *    OK-key action: setSwitchSelect(selectIds[cursor], 1) + body-page
 *    advance + the close fade; a timeout starts the fade at phase 2.
 *  - the fade advances on every OTHER frame (MainFrame[0] parity,
 *    @0x3dc00 `tst r3,#1`); at phase 8 the next frame closes the popup and
 *    resumes the script (closeEvtPopup @0x3d91c/@0x39780).
 *  - drawSelect DRAWS the phase and steps it at its TAIL (@0x3dbf8-0x3dc20);
 *    the host paints after this tick, so the previous frame's tail step
 *    lands here, before the head test `cmp #8` (@0x3d91c) — a phase-8
 *    frame is never drawn (it closes: phases 1,1,2,2,…,7,7 then close).
 *    `gameFrameCount` is that MainFrame[0] word (the body box's
 *    initTextBox zeroes it, @0x3a410 — see onSelectCommitKey). It counts
 *    EVERY frame (MainFrame_Process @0x5bf9c, stepMainFrame), not only the
 *    select's: tick() steps it at the frame head and hands the previous
 *    value in as `frameTail`; a direct call steps it here.
 *  - drawSTimer keeps running UNDER the close fade (drawSelect @0x3da88
 *    gates it on the timed word +0x18 alone): the digits count on; only
 *    the expiry commit is gated on +0x1c == 0 (@0x3d734).
 *  - the expiry frame draws the OPEN popup: the head read +0x1c == 0 into
 *    its colours (@0x3dc38) before drawSTimer committed mid-frame
 *    (`select.timeoutFrame`, snapshot `paintPhase` 0).
 */
/** @param {any} deltaMs @param {any} [frameTail] @param {any} [selectRenderMs] @param {any} [frameHeadAt] @returns {any}
 * @this {any}
 */
export function advanceGameTimeImpl(deltaMs, frameTail = undefined, selectRenderMs = 0, frameHeadAt = undefined) {
  const headAt = frameHeadAt ?? this._frameHeadAt ?? 0;
  if (!Number.isFinite(deltaMs) || deltaMs < 0) {
    throw new RangeError(`advanceGameTime: deltaMs must be a finite non-negative number, got ${String(deltaMs)}`);
  }
  this.gameTimeMs += deltaMs;
  let tail = frameTail; // MainFrame[0] as the previous frame's tail tested it
  if (!Number.isInteger(tail)) {
    tail = this.gameFrameCount;
    this.stepMainFrame();
  }
  const sel = this.select;
  if (this.wait !== 'select' || sel === null) return null;
  sel.timeoutFrame = false; // the expiry frame was drawn; this one reads +0x1c
  if (sel.closePhase >= 1) {
    if (sel.fadeTail === true && sel.closePhase <= 7 && (tail & 1) === 0) sel.closePhase += 1;
    sel.fadeTail = true; // this frame draws the phase; its tail steps next tick
    if (sel.closePhase === ROP2_SELECT.close.closeAt) {
      this.finishSelectResume(sel.id); // @0x3d918 cmp #8 → closeEvtPopup
      return 'closed';
    }
    if (!this.skipping) this._drawRoP2SelectTimer(deltaMs, { answered: true, renderMs: selectRenderMs, frameHeadAt: headAt });
    return null;
  }
  if (this.skipping) return null;
  return this._drawRoP2SelectTimer(deltaMs, { answered: false, renderMs: selectRenderMs, frameHeadAt: headAt });
}

/* EventMgr_drawSelect's timer block @0x3da80-0x3db2c, one drawn frame of a
 *  TIMED select (+0x18 > 0): a paused STimer (the menu's @0x3d330) is
 *  resumed first (@0x3da94-0x3daa4 → STimerPause(0) @0x3dc54; the resumed
 *  base @0x3a298-0x3a2a0 charges this frame nothing), then drawSTimer
 *  @0x3d484 reads the wall clock and draws the digits; its expiry commit
 *  (@0x3d728-0x3d770) needs the answer still open (+0x1c == 0 @0x3d734).
 *  `renderMs` is the S18-R3-02 Render-time sample: drawSTimer's running arm
 *  calls MC_knlCurrentTime at @0x3d798 AFTER EventMgr_Render's Process work,
 *  so the digits/commit read the elapsed at the DRAW, not at the frame head.
 *  The host passes `now(Render) - frameStart`; the sample is banked here and
 *  the next frame's delta consumes it (never charged twice). */
/** @param {any} delta @param {any} site @param {any} detail @returns {any}
 * @this {any}
 */
export function _clampSelectWallDeltaImpl(delta, site, detail) {
  if (delta < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', site, detail)) {
    return 0;
  }
  return delta;
}

/** @param {any} frameHeadAt @returns {any}
 * @this {any}
 */
export function _selectRenderHeadImpl(frameHeadAt) {
  if (Number.isFinite(frameHeadAt) && frameHeadAt > 0) return frameHeadAt;
  if (Number.isFinite(this._frameHeadAt) && this._frameHeadAt > 0) return this._frameHeadAt;
  return 0;
}

/** @param {any} sel @param {any} renderMs @returns {any}
 * @this {any}
 */
export function _selectTimerPausedStepImpl(sel, renderMs) {
  const resumeSample = this._sampleWallClockNow();
  sel.timerPaused = false;
  sel.firstDrawDone = true;
  this._selectMidFrameOffsetMs = 0;
  this._selectRenderPrechargedMs = 0;
  this._lastCallClockAnchors.selectAt = resumeSample;
  sel.timerAnchorMs = resumeSample;

  // EventMgr_drawSTimer @0x3db2c then runs immediately on this frame:
  // samples MC_knlCurrentTime at @0x3d798 for remaining/display and @0x3d7c8 for expiry.
  const sample1 = this._sampleWallClockNow();
  const sample2 = this._sampleWallClockNow();
  const baseElapsed = this._clampSelectWallDelta(sel.timerElapsedMs, 'EventMgr_drawSTimer:floor-negative-elapsed', {
    mapId: this.mapId,
    timerElapsedMs: sel.timerElapsedMs,
  });
  const renderMsFloor = Number.isFinite(renderMs) && renderMs > 0 ? Math.floor(renderMs) : 0;
  // ORIGINAL-BUG P2-S02-R5-01 (gated under Approved ROP2-B24): EventMgr_drawSTimer @0x3d77c-@0x3d7e4 subtracts signed current-time samples from the STimerPause(0) anchor (@0x3a298) with no zero floor
  const raw1 = sample1 !== null && resumeSample !== null ? sample1 - resumeSample : renderMsFloor;
  const raw2 = sample2 !== null && resumeSample !== null ? sample2 - resumeSample : raw1;
  const extra1 = this._clampSelectWallDelta(raw1, 'EventMgr_drawSTimer:clamp-paused-delta', { mapId: this.mapId, delta: raw1 });
  const extra2 = this._clampSelectWallDelta(raw2, 'EventMgr_drawSTimer:clamp-paused-delta-2', { mapId: this.mapId, delta: raw2 });
  return { baseElapsed, extra1, extra2, prechargedMs: extra2, consumedSample: sample2 ?? sample1 ?? resumeSample };
}

/** @param {any} sel @param {any} deltaMs @param {any} renderMs @param {any} frameHeadAt @returns {any}
 * @this {any}
 */
export function _selectTimerCreationStepImpl(sel, deltaMs, renderMs, frameHeadAt) {
  sel.firstDrawDone = true;
  const anchor = sel.timerAnchorMs ?? this._lastCallClockAnchors.selectAt;
  const sample1 = this._sampleWallClockNow();
  const sample2 = this._sampleWallClockNow();
  const renderSample = sample2 ?? sample1;
  const renderMsFloor = Number.isFinite(renderMs) && renderMs > 0 ? Math.floor(renderMs) : 0;
  const head = this._selectRenderHead(frameHeadAt);
  const rawRender1 = sample1 !== null && head > 0 ? sample1 - head : renderMsFloor;
  const rawRender2 = sample2 !== null && head > 0 ? sample2 - head : rawRender1;
  const renderExtra1 = this._clampSelectWallDelta(rawRender1, 'EventMgr_drawSTimer:clamp-creation-render-delta', { mapId: this.mapId, delta: rawRender1 });
  const renderExtra2 = this._clampSelectWallDelta(rawRender2, 'EventMgr_drawSTimer:clamp-creation-render-delta-2', { mapId: this.mapId, delta: rawRender2 });
  const flooredElapsed = this._clampSelectWallDelta(sel.timerElapsedMs, 'EventMgr_drawSTimer:floor-negative-elapsed', {
    mapId: this.mapId,
    timerElapsedMs: sel.timerElapsedMs,
  });

  if (sample1 !== null && anchor !== null) {
    // ORIGINAL-BUG P2-S02-R5-01 (gated under Approved ROP2-B24): EventMgr_drawSTimer @0x3d77c-@0x3d7e4 subtracts signed current-time samples from the STimerOn anchor (@0x3a4a8) with no zero floor
    const raw1 = sample1 - anchor;
    const raw2 = sample2 !== null ? sample2 - anchor : raw1;
    const extra1 = this._clampSelectWallDelta(raw1, 'EventMgr_drawSTimer:clamp-anchor-delta', { mapId: this.mapId, delta: raw1 });
    const extra2 = this._clampSelectWallDelta(raw2, 'EventMgr_drawSTimer:clamp-anchor-delta-2', { mapId: this.mapId, delta: raw2 });
    const creationAnchor = head > 0 ? Math.max(head, anchor) : 0;
    const rawPrecharged = creationAnchor > 0 && renderSample !== null
      ? renderSample - creationAnchor
      : renderExtra2;
    const prechargedMs = this._clampSelectWallDelta(rawPrecharged, 'EventMgr_drawSTimer:clamp-creation-precharge', { mapId: this.mapId, prechargedMs: rawPrecharged });
    return { baseElapsed: flooredElapsed, extra1, extra2, prechargedMs, consumedSample: renderSample ?? anchor };
  }
  const baseElapsed = flooredElapsed + (deltaMs > 0 ? deltaMs : 0);
  return { baseElapsed, extra1: renderExtra1, extra2: renderExtra2, prechargedMs: renderExtra2, consumedSample: renderSample };
}

/** @param {any} sel @param {any} deltaMs @param {any} renderMs @param {any} frameHeadAt @returns {any}
 * @this {any}
 */
export function _selectTimerRunningStepImpl(sel, deltaMs, renderMs, frameHeadAt) {
  // S18-R3-02: EventMgr_drawSTimer @0x3d484 samples MC_knlCurrentTime
  // independently at @0x3d798 for the remaining/display digits and at
  // @0x3d7c8 for the expiry compare.
  const sample1 = this._sampleWallClockNow();
  const sample2 = this._sampleWallClockNow();
  const safeDelta = this._clampSelectWallDelta(deltaMs, 'EventMgr_drawSTimer:clamp-negative-delta', { mapId: this.mapId, deltaMs });
  const offset = this._selectMidFrameOffsetMs > 0 ? this._selectMidFrameOffsetMs : 0;
  const skipMs = offset > 0 ? Math.min(safeDelta, offset) : 0;
  this._selectMidFrameOffsetMs = offset - skipMs;
  const precharged = Number.isFinite(this._selectRenderPrechargedMs) ? this._selectRenderPrechargedMs : 0;
  const headCharge = safeDelta - skipMs;
  const consumed = precharged > 0
    ? Math.min(headCharge, precharged)
    : (precharged < 0 ? precharged : 0);
  this._selectRenderPrechargedMs = 0;
  const flooredElapsed = this._clampSelectWallDelta(sel.timerElapsedMs, 'EventMgr_drawSTimer:floor-negative-elapsed', {
    mapId: this.mapId,
    timerElapsedMs: sel.timerElapsedMs,
  });
  const baseElapsed = flooredElapsed + (headCharge - consumed);

  const head = this._selectRenderHead(frameHeadAt);
  const hasHeadSample = sample1 !== null && head > 0;
  const renderExtra1 = hasHeadSample
    ? sample1 - head
    : (Number.isFinite(renderMs) && renderMs > 0 ? Math.floor(renderMs) : 0);
  const renderExtra2 = sample2 !== null && head > 0 ? sample2 - head : renderExtra1;

  // ORIGINAL-BUG P2-S02-R5-01 (gated under Approved ROP2-B24): EventMgr_drawSTimer @0x3d77c-@0x3d7e4 preserves signed sample-minus-anchor without clamping negative deltas
  const rawExtra1 = hasHeadSample
    ? renderExtra1 - this._selectMidFrameOffsetMs
    : Math.max(0, renderExtra1 - this._selectMidFrameOffsetMs);
  const extra1 = this._clampSelectWallDelta(rawExtra1, 'EventMgr_drawSTimer:clamp-step-delta', { mapId: this.mapId, delta: rawExtra1 });
  const rawExtra2 = (sample2 !== null && head > 0)
    ? renderExtra2 - this._selectMidFrameOffsetMs
    : (hasHeadSample ? extra1 : Math.max(0, renderExtra2 - this._selectMidFrameOffsetMs));
  const extra2 = this._clampSelectWallDelta(rawExtra2, 'EventMgr_drawSTimer:clamp-step-delta-2', { mapId: this.mapId, delta: rawExtra2 });
  const prechargedMs = this._clampSelectWallDelta(renderExtra2, 'EventMgr_drawSTimer:clamp-step-precharge', { mapId: this.mapId, prechargedMs: renderExtra2 });
  return { baseElapsed, extra1, extra2, prechargedMs, consumedSample: sample2 ?? sample1 };
}

/** @param {any} deltaMs @param {any} [opts] @returns {any}
 * @this {any}
 */
export function _drawRoP2SelectTimerImpl(deltaMs, opts = {}) {
  const { answered, renderMs = 0, frameHeadAt = this._frameHeadAt ?? 0, creation = false } = opts;
  const sel = this.select;
  if (!(Number.isInteger(sel.timerTotalSec) && sel.timerTotalSec > 0)) return null;

  let step;
  if (sel.timerPaused === true) {
    step = this._selectTimerPausedStep(sel, renderMs);
  } else if (creation === true || !sel.firstDrawDone) {
    step = this._selectTimerCreationStep(sel, deltaMs, renderMs, frameHeadAt);
  } else {
    step = this._selectTimerRunningStep(sel, deltaMs, renderMs, frameHeadAt);
  }

  const elapsed1 = step.baseElapsed + step.extra1;
  const elapsed2 = step.baseElapsed + step.extra2;
  const limitMs = sel.timerTotalSec * 1000;

  // Native EventMgr_drawSTimer @0x3d484:
  // First read @0x3d798 computes remaining in r6:r7 = limit - elapsed1.
  // Second read @0x3d7c8 computes elapsed in r2:r3 = elapsed2.
  // Only elapsed2 >= limitMs forces display seconds to zero (0x3d500..0x3d520 / 0x3d7ec).
  // Otherwise 0x3d800..0x3d884 derives display seconds from first-read remaining.
  // 0x3d728..0x3d760 commits timeout if and only if display seconds <= 0.
  let displaySeconds;
  if (elapsed2 >= limitMs) {
    displaySeconds = 0;
  } else {
    const remaining1 = limitMs - elapsed1;
    displaySeconds = remaining1 <= 0 ? 0 : Math.floor(((remaining1 % 3600000) % 60000) / 1000);
  }
  const expired = displaySeconds <= 0;

  sel.displaySeconds = displaySeconds;
  sel.timerElapsedMs = elapsed2;
  this._selectRenderPrechargedMs = step.prechargedMs;
  if (step.consumedSample !== null) {
    this._lastCallClockAnchors.selectRenderAt = step.consumedSample;
  }
  if (expired && !answered) {
    this._commitRoP2SelectTimeout();
    return 'timeout';
  }
  return null;
}

/** @param {any} sel @param {any} deltaMs @param {any} consumePrecharge @returns {any}
 * @this {any}
 */
export function _advanceSelectClockNegativeImpl(sel, deltaMs, consumePrecharge) {
  // ORIGINAL-BUG P2-S18-R4-04 / P2-S01-R5-01 / P2-S02-R5-01 (gated under Approved ROP2-B24): signed rollback reduces choice elapsed time
  if (!(Number.isInteger(sel.timerTotalSec) && sel.timerTotalSec > 0)) return null;
  if (sel.timerPaused === true) return null;
  if (applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'advanceSelectClock:clamp-negative-delta', {
    mapId: this.mapId,
    deltaMs,
    timerElapsedMs: sel.timerElapsedMs,
  })) {
    if (sel.timerElapsedMs < 0) sel.timerElapsedMs = 0;
    if (sel.firstDrawDone === false && Number.isFinite(sel.timerAnchorMs)) {
      sel.firstDrawDone = true;
      sel.timerAnchorMs = null;
    }
    const { displaySeconds } = rop2SelectTimerValue(sel.timerTotalSec, sel.timerElapsedMs, { policy: this.patchPolicy });
    sel.displaySeconds = displaySeconds;
    return null;
  }
  if (consumePrecharge) {
    const prechargeAdjust = (this._selectMidFrameOffsetMs > 0 ? this._selectMidFrameOffsetMs : 0)
      + (Number.isFinite(this._selectRenderPrechargedMs) ? this._selectRenderPrechargedMs : 0);
    this._selectMidFrameOffsetMs = 0;
    this._selectRenderPrechargedMs = 0;
    sel.timerElapsedMs += deltaMs - prechargeAdjust;
  } else {
    sel.timerElapsedMs += deltaMs;
  }
  if (sel.firstDrawDone === false && Number.isFinite(sel.timerAnchorMs)) {
    sel.firstDrawDone = true;
    sel.timerAnchorMs = null;
  }
  const { displaySeconds } = rop2SelectTimerValue(sel.timerTotalSec, sel.timerElapsedMs, { policy: this.patchPolicy });
  sel.displaySeconds = displaySeconds;
  return null;
}

/*
 * MFX-001 wall-only select accrual: EventMgr_drawSTimer @0x3d484 reads
 * MC_knlCurrentTime @0x79b6c (real ms, no frame cap), so a visible stall
 * charges the countdown the full elapsed ms. Same accrual/commit rules as
 * advanceGameTime's timer block — but NO MainFrame step and NO close-fade
 * step: frame-counted state stays slice-owned, only wall time spills over.
 */
/** @param {any} deltaMs @param {any} [opts] @returns {any}
 * @this {any}
 */
export function advanceSelectClockImpl(deltaMs, { commit = true, consumePrecharge = false, ...opts } = {}) {
  if (!Number.isFinite(deltaMs)) {
    throw new RangeError(`advanceSelectClock: deltaMs must be a finite number, got ${String(deltaMs)}`);
  }
  const safeGameDelta = this._clampSelectWallDelta(deltaMs, 'advanceSelectClock:clamp-negative-gametime', {
    mapId: this.mapId,
    deltaMs,
  });
  this.gameTimeMs = Math.max(0, this.gameTimeMs + safeGameDelta);
  const sel = this.select;
  if (this.wait !== 'select' || sel === null || this.skipping) return null;
  if (deltaMs < 0) {
    return this._advanceSelectClockNegative(sel, deltaMs, consumePrecharge);
  }
  if (commit) {
    return this._drawRoP2SelectTimer(deltaMs, { answered: sel.closePhase >= 1, ...opts });
  }
  // ORIGINAL-BUG P2-S10-R3-02: EventMgr_OnMsgEvent @0x39bb8 installs sound-only hide/show callbacks, so untimed choices retain hidden wall time in playtime.
  if (!(Number.isInteger(sel.timerTotalSec) && sel.timerTotalSec > 0) || sel.timerPaused === true) return null;
  const baseElapsed = this._clampSelectWallDelta(sel.timerElapsedMs, 'EventMgr_drawSTimer:floor-negative-elapsed', {
    mapId: this.mapId,
    timerElapsedMs: sel.timerElapsedMs,
  });
  if (consumePrecharge) {
    const offset = this._selectMidFrameOffsetMs > 0 ? this._selectMidFrameOffsetMs : 0;
    const skipMs = offset > 0 ? Math.min(deltaMs, offset) : 0;
    this._selectMidFrameOffsetMs = offset - skipMs;
    const precharged = Number.isFinite(this._selectRenderPrechargedMs) ? this._selectRenderPrechargedMs : 0;
    const headCharge = deltaMs - skipMs;
    const consumed = precharged > 0
      ? Math.min(headCharge, precharged)
      : (precharged < 0 ? precharged : 0);
    this._selectRenderPrechargedMs = precharged - consumed;
    sel.timerElapsedMs = baseElapsed + (headCharge - consumed);
  } else {
    sel.timerElapsedMs = baseElapsed + deltaMs;
  }
  if (sel.firstDrawDone === false && Number.isFinite(sel.timerAnchorMs)) {
    sel.firstDrawDone = true;
    sel.timerAnchorMs = null;
  }
  const { displaySeconds } = rop2SelectTimerValue(sel.timerTotalSec, sel.timerElapsedMs, { policy: this.patchPolicy });
  sel.displaySeconds = displaySeconds;
  return null;
}

/* MainFrame_Process @0x5bf9c: MainFrame[0] += 1 at every frame head, back
 *  to 0 once the old word passed 1000 (`cmp #0x3e8; …; ble` → str #0). The
 *  host steps it for frames the VM does not tick (menus, quick menu,
 *  QuikSave, minigames). */
/** @this {any} */
export function stepMainFrameImpl() {
  const old = this.gameFrameCount | 0;
  this.gameFrameCount = old > 1000 ? 0 : (old + 1) | 0;
  return this.gameFrameCount;
}

/* S21-V02: timerCB @0x68c80 runs MainFrame_Process @0x5bf9c before
 *  MainFrame_Render -> EventMgr_Render @0x3fb08 consumes pending touches
 *  (@0x3fcb8-@0x3fcc4). Count the MainFrame step before EventMgr touch
 *  dispatch so initTextBox @0x3a410 zeroes MainFrame[0] after the increment,
 *  without tick() incrementing it a second time on the same slice. */
/** @this {any} */
export function preStepMainFrameForEventSliceImpl() {
  this._preSteppedFrameTail = this.gameFrameCount | 0;
  const next = this.stepMainFrame();
  this._mainFramePreStepped = true;
  return next;
}

/** @this {any} */
export function clearPreSteppedMainFrameImpl() {
  this._mainFramePreStepped = false;
}

/* @0x3d728-0x3d770: byte-identical to the OK-key commit (@0x3d3a0-0x3d3dc) —
 *  the row the cursor is on (default 0, MenuFrame_setSelMenu @0x6135c),
 *  its select-switch bit := 1, nothing else, no other chunk dispatched. */
/** @this {any} */
export function _commitRoP2SelectTimeoutImpl() {
  const sel = this.select;
  const index = sel.selected;
  const switchId = sel.selectIds?.[index] ?? null;
  // This frame already drew the question box (drawText @0x3fbec precedes
  // drawSelect) and the popup's open colours (head @0x3dc38): the host
  // paints the expiry frame open (paintPhase 0) — set before the body box
  // takes the OK so its frame view is kept too (boot onSelectCommitKey).
  sel.timeoutFrame = true;
  this.beginSelectConfirm(index, sel.id); // RoP2 override writes setSwitchSelect + selectResult
  // The expiry runs INSIDE this frame's drawSelect (drawSTimer @0x3db2c),
  // so its tail (@0x3dc00) tests MainFrame[0] in the same frame — after the
  // body box took the OK (@0x3d770; a close zeroed the word): 1 → 2 on an
  // even word (the usual case), else 1. That tail step is spent here.
  sel.closePhase = (this.gameFrameCount & 1) === 0 ? ROP2_SELECT.close.timeoutStartsAt : 1;
  sel.fadeTail = false;
  this.effects.push({
    type: 'selectTimeout', mapId: this.mapId, index, switchId, selectId: sel.id,
  });
}

/* MenuFrame_keyUpDown @0x616e0 seam: UP -1/'2' → -1, DOWN -2/'8' → +1.
 *  Rejects once the answer is committed (SEL+0x1c != 0 ⇔ closePhase != 0).
 *  MenuFrame_shiftRow @0x615d0 WRAPS (never clamps): first-row UP lands on
 *  the last row (mla @0x61628), last-row DOWN on the first (@0x61670-0x6168c). */
/** @param {any} delta @returns {any}
 * @this {any}
 */
export function moveSelectCursorImpl(delta) {
  this.throwIfBlocked();
  if (this.wait !== 'select' || this.select === null) {
    throw new PackError('ROP2_VM', `moveSelectCursor: not waiting for selection (wait=${this.wait})`);
  }
  const sel = this.select;
  if (sel.closePhase !== 0) return { moved: false, answered: true, selected: sel.selected };
  if (!Number.isInteger(delta)) throw new RangeError(`moveSelectCursor: delta must be an integer, got ${String(delta)}`);
  // Single-column script choices (op64 = 3 rows, op65 = 2): modulo the
  // option count — UP at row 0 highlights the last row (@0x6161c-0x61640).
  const count = sel.options.length;
  const next = ((sel.selected + delta) % count + count) % count;
  if (next === sel.selected) return { moved: false, selected: next };
  sel.selected = next;
  this.effects.push({ type: 'selectCursor', mapId: this.mapId, selected: next, selectId: sel.id });
  return { moved: true, selected: next };
}

/* EventMgr_checkTouchSelect @0x39ab8-0x39ae0 two-tap: a tap on a
 *  NON-current row moves the highlight only; a tap on the CURRENT row is
 *  the OK key (commit + fade start at phase 1). Answered ⇒ swallowed. */
/** @param {any} index @returns {any}
 * @this {any}
 */
export function pickSelectRowImpl(index) {
  this.throwIfBlocked();
  if (this.wait !== 'select' || this.select === null) {
    throw new PackError('ROP2_VM', `pickSelectRow: not waiting for selection (wait=${this.wait})`);
  }
  const sel = this.select;
  if (sel.closePhase !== 0) return { confirmed: false, moved: false, answered: true, closePhase: sel.closePhase };
  if (!Number.isInteger(index) || index < 0 || index >= sel.options.length) {
    throw new RangeError(`pickSelectRow: index ${index} out of range for ${sel.options.length} options`);
  }
  if (index !== sel.selected) {
    sel.selected = index;
    this.effects.push({ type: 'selectCursor', mapId: this.mapId, selected: index, selectId: sel.id });
    return { confirmed: false, moved: true, selected: index };
  }
  const snapshot = this.beginSelectConfirm(index, sel.id);
  return { confirmed: true, moved: false, closePhase: sel.closePhase, snapshot };
}

/* The pause EDGE of EventMgr_STimerPause @0x3a25c (pause arm @0x3a2a8-0x3a2cc):
 *  `accum := accum - anchor + MC_knlCurrentTime()` is read at the wall time of
 *  the key that opens the notebook (EventMgr_KeyPressed CLR @0x3d44c-0x3d464,
 *  '7'/'9' @0x3d330-0x3d348), so every ms since the last admitted frame is
 *  kept. The host calls this with that interval right BEFORE
 *  setSelectTimerPaused(true); the already-paused / answered / untimed gates
 *  mirror @0x3a270-0x3a288. Returns whether time was charged. */
/** @param {any} sinceFrameMs @returns {any}
 * @this {any}
 */
export function foldSelectTimerWallImpl(sinceFrameMs) {
  const sel = this.select;
  if (this.wait !== 'select' || sel === null) return false;
  if (sel.closePhase !== 0 || sel.timerPaused === true) return false;
  if (!(Number.isInteger(sel.timerTotalSec) && sel.timerTotalSec > 0)) return false;
  // ORIGINAL-BUG P2-S02-R5-01 (gated under Approved ROP2-B24): EventMgr_STimerPause @0x3a2a8-@0x3a2cc folds signed accum + now - anchor with no zero clamp
  if (!Number.isFinite(sinceFrameMs) || sinceFrameMs === 0) return false;
  if (sinceFrameMs < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'EventMgr_STimerPause:clamp-negative-wall', {
    mapId: this.mapId,
    sinceFrameMs,
    elapsedMs: sel.timerElapsedMs,
  })) {
    sel.timerElapsedMs = Math.max(0, sel.timerElapsedMs);
    return false;
  }
  sel.timerElapsedMs += sinceFrameMs;
  const { displaySeconds } = rop2SelectTimerValue(sel.timerTotalSec, sel.timerElapsedMs, { policy: this.patchPolicy });
  sel.displaySeconds = displaySeconds;
  return true;
}

/* The menu-open pause (@0x3d330 STimerPause(1), gated on SEL+0x1c == 0)
 *  and its resume (drawSelect @0x3dc54 / EventMgr_Render @0x3fca0). No
 *  other pause exists: dialogue typing, page turns and screen effects all
 *  keep the countdown running. */
/** @param {any} flag @returns {any}
 * @this {any}
 */
export function setSelectTimerPausedImpl(flag) {
  const sel = this.select;
  if (this.wait !== 'select' || sel === null) return false;
  if (sel.closePhase !== 0) return false; // once answered the menu keys no longer pause
  const want = flag === true;
  if (sel.timerPaused !== want) {
    this._selectMidFrameOffsetMs = 0;
    this._selectRenderPrechargedMs = 0;
    this._lastCallClockAnchors.selectAt = want ? null : this._sampleWallClockNow();
  }
  sel.timerPaused = want;
  return true;
}

// ---- minigame mount seam (op20 handoff data + persisted answers) ----
