// @ts-check
/** Pack 2 VM session clocks and timers. */
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { setSwitchEvent } from '../../../../platform/classic/state.js';
import { ROP2_TRIGGER_ENTRY } from './shared.js';
import { setOp70Clock } from './core-factory.js';
import { PackError } from '../../../../platform/primitives/errors.js';

/** @param {any} g @returns {any}
 * @this {any}
 */
export function _accrueOp70PlaytimeTailImpl(g) {
  this._playtimeMidFrameOffsetMs = 0;
  if (typeof this._sampleWallClockNow === 'function') {
    const now = this._sampleWallClockNow();
    const anchor = this._lastCallClockAnchors.playtimeAt;
    if (now !== null && anchor !== null) {
      let tail = Math.floor(now - anchor);
      if (tail < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'EventMgr_op70:clamp-negative-playtime-tail', { mapId: this.mapId, tail })) {
        tail = 0;
      }
      if (tail !== 0) this.accruePlayTime(tail);
    }
  }
  this._playtimePausedByModal = true;
  this._lastCallClockAnchors.playtimeAt = null;
  if (Number.isFinite(g.playTimeMs)) {
    const safePlay = g.playTimeMs < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'EventMgr_op70:floor-negative-playtime', { mapId: this.mapId, playTimeMs: g.playTimeMs })
      ? 0
      : g.playTimeMs;
    setOp70Clock(g, { playTimeMs: safePlay, menuReturn: false });
  }
}

// ---- VM-owned chapter clock (GameFrame timer, MC_knlCurrentTime model) ----

/* GameFrame_TimerOff @0x43224: a NO-OP unless the HUD image is loaded (the
 *  G+0x44 guard @0x4322c); otherwise TimerInit + disarm BOTH alarm bytes
 *  (@0x4324c-0x43260) + destroy the HUD image. */
/** @this {any} */
export function _timerOffRoP2Impl() {
  const t = this.game.timer2;
  this._roomTimerPaintRemainMs = null;
  this._roomTimerRenderPrechargedMs = 0;
  this._chapterMidFrameOffsetMs = 0;
  this._lastCallClockAnchors.chapterAt = null;
  if (!t.loaded) return false;
  t.limitMs = 0;
  t.elapsedMs = 0;
  t.paused = false;
  t.loaded = false;
  t.tickAlarmMinutes = -1;
  t.tickAlarmEventId = -1;
  this.game.timer = { minutes: 0, running: false };
  return true;
}

/*
 * [round-2 item 7] The D5 `_lPlayTime` fold for a frame the pump does not
 * tick: the gameover presentation (GameFrame_drawGameOver runs inside
 * EventMgr_Render, whose head resumes the clock @0x3fcd0 `PlaytimePause(0)`)
 * keeps the play clock running until QuikSave_OnMsgOpen(1)'s
 * `PlaytimePause(1)` (@0x45b48) folds it for the collection save
 * (GameData_SaveEndSwitch @0x415e0 reads the folded word). The host's
 * gameover adapter owns those frames and reports them here; uncapped during
 * accrual (GameFrame_PlaytimePause @0x42fe8-@0x42ff8; PlaytimeForRank
 * @0x42ad0 caps only at GameData_SaveGame @0x419a0 / SaveEndSwitch @0x415f0).
 */
/** @param {any} deltaMs @returns {any}
 * @this {any}
 */
export function accruePlayTimeImpl(deltaMs) {
  const g = this.game;
  // ORIGINAL-BUG P2-S18-R4-01 (gated under Approved ROP2-B24): PlaytimePause banks the signed total _lPlayTime + now - anchor (@0x42fe8-@0x42ff8) with no lower bound, so a banked negative total is kept, never reset to zero
  let prior = Number.isFinite(g.playTimeMs) ? g.playTimeMs : 0;
  if (this._playtimePausedByModal) return prior;
  if (!Number.isFinite(deltaMs) || deltaMs === 0) return prior;
  if (deltaMs < 0) {
    // ORIGINAL-BUG P2-S18-R4-04 (gated under Approved ROP2-B24): guest currentTime uses ftime; signed clock rollback during hide decreases elapsed time instead of clamping to zero
    if (applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_PlaytimePause:clamp-negative-delta', { mapId: this.mapId, deltaMs, prior })) {
      g.playTimeMs = Math.max(0, prior);
      return g.playTimeMs;
    }
    g.playTimeMs = prior + deltaMs;
    return g.playTimeMs;
  }
  if (prior < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_PlaytimePause:floor-negative-total', { mapId: this.mapId, prior })) {
    prior = 0;
  }
  const offset = this._playtimeMidFrameOffsetMs > 0 ? this._playtimeMidFrameOffsetMs : 0;
  const skipMs = offset > 0 ? Math.min(deltaMs, offset) : 0;
  this._playtimeMidFrameOffsetMs = offset - skipMs;
  const netMs = deltaMs - skipMs;
  if (netMs <= 0) {
    g.playTimeMs = prior;
    return prior;
  }
  g.playTimeMs = prior + netMs;
  if (this._lastCallClockAnchors?.playtimeAt !== null && Number.isFinite(this._lastCallClockAnchors?.playtimeAt) && netMs > 0) {
    this._lastCallClockAnchors.playtimeAt += netMs;
  }
  return g.playTimeMs;
}

/*
 * SP4 poll-free wall charge: the chapter clock runs on EVERY frame unless
 * a pause owner holds it (the 18 TimerPause @0x430c0 callers: OK verbs,
 * '*', select+menu, menu/quicksave/quickmenu, alarm, minigame edges,
 * hide). EventMgr/loader frames accrue but never poll — the drawTimer
 * POLL runs solely where drawTimer is called (idle GameFrame via tick,
 * minigame PLAY via advanceGameClock mode 1). Returns the new word.
 */
/** @param {any} deltaMs @returns {any}
 * @this {any}
 */
export function accrueChapterTimeImpl(deltaMs) {
  if (!Number.isFinite(deltaMs)) {
    throw new RangeError(`accrueChapterTime: deltaMs must be a finite number, got ${String(deltaMs)}`);
  }
  const t = this.game.timer2;
  if (!t.loaded || t.limitMs <= 0 || t.paused) return t.elapsedMs;
  this._roomTimerPaintRemainMs = null;
  if (deltaMs < 0) {
    // ORIGINAL-BUG P2-S18-R4-04 / P2-S17-R4-03 (gated under Approved ROP2-B24): signed clock rollback during hide decreases chapter elapsed time
    if (applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_TimerPause:clamp-negative-chapter-delta', { mapId: this.mapId, deltaMs, elapsedMs: t.elapsedMs })) {
      t.elapsedMs = Math.max(0, t.elapsedMs);
      return t.elapsedMs;
    }
    t.elapsedMs += deltaMs;
    return t.elapsedMs;
  }
  if (t.elapsedMs < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_TimerPause:floor-negative-chapter', { mapId: this.mapId, elapsedMs: t.elapsedMs })) {
    t.elapsedMs = 0;
  }
  t.elapsedMs += deltaMs;
  if (this._lastCallClockAnchors?.chapterAt !== null && Number.isFinite(this._lastCallClockAnchors?.chapterAt) && deltaMs > 0) {
    this._lastCallClockAnchors.chapterAt += deltaMs;
  }
  return t.elapsedMs;
}

/** @param {any} clock @param {any} t @returns {any}
 * @this {any}
 */
export function _computeTimerPauseExtraImpl(clock, t) {
  if (clock !== null) {
    const sample = typeof clock === 'function' ? clock() : (Number.isFinite(clock) ? clock : 0);
    let extra = Number.isFinite(sample) ? Math.floor(sample) : 0;
    if (extra < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_TimerPause:clamp-negative-extra', { mapId: this.mapId, extra, elapsedMs: t.elapsedMs })) {
      extra = 0;
    }
    return extra;
  }
  if (typeof this._sampleWallClockNow !== 'function') return 0;
  const now = this._sampleWallClockNow();
  const anchor = this._lastCallClockAnchors.chapterAt;
  if (now === null || anchor === null) return 0;
  let extra = Math.floor(now - anchor);
  if (extra < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_TimerPause:clamp-negative-wall-extra', { mapId: this.mapId, extra, elapsedMs: t.elapsedMs })) {
    extra = 0;
  }
  return extra;
}

/* GameFrame_TimerPause @0x430c0: arg 1 = freeze, 0 = run; a NO-OP while
 *  the duration is 0 (@0x430cc) or when the flag already holds the wanted
 *  value (@0x430dc). */
/** @param {any} flag @param {any} [clock] @returns {any}
 * @this {any}
 */
export function pauseGameTimerImpl(flag, clock = null) {
  const t = this.game.timer2;
  const want = flag === true;
  if (t.limitMs <= 0) return false;
  if (t.paused === want) return false;
  if (want) {
    // ORIGINAL-BUG P2-S01-R5-01 / P2-S02-R5-V02 (gated under Approved ROP2-B24): GameFrame_TimerPause @0x4310c-@0x4311c stores signed elapsed + now - anchor with no zero clamp
    const extra = this._computeTimerPauseExtra(clock, t);
    if (extra !== 0) t.elapsedMs += extra;
    if (t.elapsedMs < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_TimerPause:floor-negative-elapsed', { mapId: this.mapId, elapsedMs: t.elapsedMs })) {
      t.elapsedMs = 0;
    }
  }
  this._roomTimerPaintRemainMs = null;
  this._roomTimerRenderPrechargedMs = 0;
  this._chapterMidFrameOffsetMs = 0;
  this._lastCallClockAnchors.chapterAt = want ? null : this._sampleWallClockNow();
  t.paused = want;
  return true;
}

/** @param {any} fn @returns {any}
 * @this {any}
 */
export function setWallClockNowImpl(fn) {
  this._hostWallNowFn = typeof fn === 'function' ? fn : null;
}

/** @this {any} */
export function _sampleWallClockNowImpl() {
  const fn = typeof this._activeWallNowFn === 'function' ? this._activeWallNowFn : this._hostWallNowFn;
  if (typeof fn !== 'function') return null;
  const v = fn();
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : null;
}

/** @this {any} */
export function lastClockAnchorsImpl() {
  return { ...this._lastCallClockAnchors };
}

/** @this {any} */
export function clearRoomTimerRenderPrechargeImpl() {
  this._roomTimerPaintRemainMs = null;
  this._roomTimerRenderPrechargedMs = 0;
  this._chapterMidFrameOffsetMs = 0;
}

/** @this {any} */
export function clearHostClockPrechargesImpl() {
  this._roomTimerPaintRemainMs = null;
  this._roomTimerRenderPrechargedMs = 0;
  this._playtimeMidFrameOffsetMs = 0;
  this._selectMidFrameOffsetMs = 0;
  this._selectRenderPrechargedMs = 0;
  this._chapterMidFrameOffsetMs = 0;
}

/** @param {any} offsetMs @returns {any}
 * @this {any}
 */
export function notePlaytimeMidFrameOffsetImpl(offsetMs) {
  this._playtimeMidFrameOffsetMs = Number.isFinite(offsetMs) && offsetMs > 0 ? Math.floor(offsetMs) : 0;
}

/** @param {any} offsetMs @returns {any}
 * @this {any}
 */
export function noteSelectMidFrameOffsetImpl(offsetMs) {
  this._selectMidFrameOffsetMs = Number.isFinite(offsetMs) && offsetMs > 0 ? Math.floor(offsetMs) : 0;
}

/** @param {any} offsetMs @returns {any}
 * @this {any}
 */
export function noteChapterMidFrameOffsetImpl(offsetMs) {
  this._chapterMidFrameOffsetMs = Number.isFinite(offsetMs) && offsetMs > 0 ? Math.floor(offsetMs) : 0;
}

/* GameFrame_PlaytimePause @0x42f98: G[0x38] holds the pause byte (1 =
 *  frozen by a GameFrame-origin GameMenu @0x44ed0 or world QuikSave(0)
 *  @0x44f74/@0x45b48; 0 = running). When arg == 0 (@0x42fc8), native stamps
 *  G[0x30] = MC_knlCurrentTime() without folding into _lPlayTime, so the
 *  first resumed GameFrame_Process (@0x45940) or EventMgr_Render (@0x3fcd0)
 *  after the owner hands back charges 0 ms for the gap since the last owner
 *  frame. */
/** @param {any} flag @param {any} [clock] @returns {any}
 * @this {any}
 */
export function pausePlayTimeImpl(flag, clock = null) {
  const want = flag === true;
  if (this.playTimePaused === want) return false;
  if (want) {
    if (clock !== null) {
      const sample = typeof clock === 'function' ? clock() : (Number.isFinite(clock) ? clock : 0);
      const extra = Number.isFinite(sample) ? Math.floor(sample) : 0;
      if (extra !== 0) this.accruePlayTime(extra);
    } else if (typeof this._sampleWallClockNow === 'function') {
      const now = this._sampleWallClockNow();
      const anchor = this._lastCallClockAnchors.playtimeAt;
      if (now !== null && anchor !== null) {
        const extra = Math.floor(now - anchor);
        if (extra !== 0) this.accruePlayTime(extra);
      }
    }
  }
  this._playtimeMidFrameOffsetMs = 0;
  this._lastCallClockAnchors.playtimeAt = want ? null : this._sampleWallClockNow();
  this.playTimePaused = want;
  return true;
}

/** @param {any} deltaMs @returns {any}
 * @this {any}
 */
export function _consumeRoomTimerPrechargeImpl(deltaMs) {
  const midOff = this._chapterMidFrameOffsetMs > 0 ? this._chapterMidFrameOffsetMs : 0;
  const skipMid = midOff > 0 ? Math.min(deltaMs, midOff) : 0;
  this._chapterMidFrameOffsetMs = midOff - skipMid;
  const afterMid = deltaMs - skipMid;
  if (this._roomTimerRenderPrechargedMs < 0) this._roomTimerRenderPrechargedMs = 0;
  const precharged = this._roomTimerRenderPrechargedMs > 0 ? this._roomTimerRenderPrechargedMs : 0;
  const consumed = precharged > 0 ? Math.min(afterMid, precharged) : 0;
  this._roomTimerRenderPrechargedMs = precharged - consumed;
  return afterMid - consumed;
}

/** @param {any} deltaMs @param {any} mode @param {any} clock @param {any} deferPoll @returns {any}
 * @this {any}
 */
export function _advanceClockResumeImpl(deltaMs, mode, clock, deferPoll) {
  this._minigameResumedTimerThisCall = false;
  this._roomTimerPaintRemainMs = null;
  if (!Number.isFinite(deltaMs) || deltaMs < 0) {
    throw new RangeError(`advanceGameClock: deltaMs must be a finite non-negative number, got ${String(deltaMs)}`);
  }
  if (mode === 1 && deltaMs > 0) this.accruePlayTime(deltaMs);
  const t = this.game.timer2;
  if (t.limitMs === 0) return { done: true, value: null }; // 0x430cc limit guard
  if (mode === 1 && t.paused) {
    if (deferPoll) return { done: true, value: null }; // Process accrual cannot resume the Render-owned chapter clock.
    // DGI-003: MiniGame_Render @0x687f0 TimerPause(0) only stamps wall time
    // into start+0x18 (@0x430f4 bl / @0x430f8 strd) — remain is DERIVED
    // (limit-(banked+now-start)), so the resume frame accrues ~0 and only
    // polls (@0x687f8 fallthrough b drawTimer(1)).
    this.pauseGameTimer(false);
    this._minigameResumedTimerThisCall = true;
    return { done: true, value: this.pollTimer(mode, clock) };
  }
  if (t.paused) return { done: true, value: null }; // 0x43070 freeze (menu/select/popup pauses stand)
  return { done: false };
}

/** @param {any} mode @param {any} prePollMs @returns {any}
 * @this {any}
 */
export function _advanceClockPrePollImpl(mode, prePollMs) {
  const t = this.game.timer2;
  // S13-V01: in mode 1 (PLAY minigame), GameFrame_drawTimer(1) @0x45108 polls after
  // Process/KeyProc and family render. Charge the pre-poll render span and record it
  // in _roomTimerRenderPrechargedMs so the next frame does not double-charge.
  if (mode === 1) {
    const extra = Number.isFinite(prePollMs) && prePollMs > 0 ? Math.floor(prePollMs) : 0;
    if (extra > 0) {
      t.elapsedMs += extra;
      this._roomTimerRenderPrechargedMs = (this._roomTimerRenderPrechargedMs > 0 ? this._roomTimerRenderPrechargedMs : 0) + extra;
    }
  }
}

/*
 * Accrue VM game time onto the chapter timer and run the drawTimer poll,
 * mirroring one native GameFrame Render (accrue wall time → @0x45108).
 * `mode`: 0 = room HUD (alarm eligible), 1 = minigame HUD (alarm suppressed,
 * expiry live — MiniGame_Render @0x6879c/0x687a8 `mov r0,#1 / b @0x45108`).
 * Frame accrual never reads wall time, so skip-drive and tick-acceleration
 * move the clock honestly (and the pause policy —
 * resolved-unknowns [timer-clock-model] — is enforced by the `paused` flag
 * the frame-owner rules maintain: room-idle ticks resume, everything else
 * leaves the flag standing). SP4: event frames accrue through
 * accrueChapterTime (no poll); this entry keeps accrue+poll for the two
 * drawTimer owners only.
 *
 * Mode 1 carries the MiniGame_Render @0x68790-0x687f4 resume edge: an
 * in-play minigame frame (the host only calls with the PLAY popup, i.e.
 * native ctx[+4]==-1 past the @0x6878c popup gate) lifts a paused chapter
 * clock with TimerPause(0) and then falls through to drawTimer(1) in the
 * SAME frame (@0x687f8 `b @0x6879c`) — the resume frame only POLLS:
 * TimerPause(0) stamps wall time (@0x430f4/@0x430f8), it accrues ~0
 * (DGI-003). Mode 0 never resumes: menu, dialogue, select and popup
 * pauses stand until their own owner lifts them.
 *
 * SP3: mode 1 also accrues _lPlayTime — minigame paths own no PlaytimePause
 * caller, so every in-play frame runs it (independent of the chapter: even
 * with the chapter off or paused). Mode 0 leaves playtime to tick().
 */
/** @param {any} deltaMs @param {any} [mode] @param {any} [clock] @param {any} [opts] @returns {any}
 * @this {any}
 */
export function advanceGameClockImpl(deltaMs, mode = 0, clock = null, { now = null, prePollMs = 0, deferPoll = false } = {}) {
  const prevWallNowFn = this._activeWallNowFn;
  if (prevWallNowFn === null) {
    const liveSelectAt = this.wait === 'select' && this.select && !this.select.firstDrawDone ? (this.select.timerAnchorMs ?? null) : null;
    this._lastCallClockAnchors = { playtimeAt: null, selectAt: liveSelectAt, chapterAt: null };
  }
  if (typeof now === 'function') this._activeWallNowFn = now;
  try {
    const resumed = this._advanceClockResume(deltaMs, mode, clock, deferPoll);
    if (resumed.done) return resumed.value;
    const netChapterMs = this._consumeRoomTimerPrecharge(deltaMs);
    const t = this.game.timer2;
    if (netChapterMs > 0) t.elapsedMs += netChapterMs;
    this._advanceClockPrePoll(mode, prePollMs);
    return deferPoll ? null : this.pollTimer(mode, clock);
  } finally {
    this._activeWallNowFn = prevWallNowFn;
  }
}

/*
 * GameFrame_drawTimer @0x45108 — the ONLY place the native detects the
 * tick alarm and expiry. Remain/elapsed are sampled once at entry
 * (@0x4511c/@0x45124); order inside one call is ALARM first (@0x45744,
 * room path only, arg 0) then EXPIRY (@0x457c0, both paths). The alarm
 * disarms both bytes, PAUSES the timer and dispatches its event with the
 * native trigger (-1/255); expiry writes event bit 44, turns the timer off
 * and dispatches condition chunk 13 with trigger 255 — bit + off happen even
 * when the chunk dispatch is rejected (out-of-range scene, e.g. 111).
 */
/*
 * S18-06: the room Render's drawTimer poll, invoked AFTER the host ran
 * GameFrame_Process/KeyProc for this frame (GameFrame_Process @0x458b4
 * calls KeyProc at 0x458e4; GameFrame_Render @0x45850 only later reaches
 * drawTimer at 0x45880). tick({deferPoll:true}) does everything else; the
 * host calls this seam once the latched key/menu decision is final.
 */
/** @param {any} [clock] @param {any} [renderDeltaMs] @param {any} [opts] @returns {any}
 * @this {any}
 */
export function pollRoomTimerImpl(clock = null, renderDeltaMs = 0, { renderTail = false, allowPaused = false } = {}) {
  const t = this.game.timer2;
  if (!t.loaded || t.limitMs === 0) return null;
  // S21-V03 / S21-R3-REVIEW-01: GameFrame_drawTimer @0x45108 polls the alarm
  // and expiry from the banked remain when TimerPause left the byte set
  // (@0x45124..@0x4513c selects banked [timer+0x20] on the paused arm,
  // reaches the @0x45740 alarm compare, and at @0x457c0/@0x45824 compares the
  // banked remain to the limit without adding wall time from MC_knlCurrentTime).
  // On the paused path we keep the poll but suppress renderDeltaMs accrual and
  // pass a null clock so post-pause wall time cannot fire expiry against a busy
  // dispatch or disarm the remaining room timer.
  const pausedAtEntry = !!t.paused;
  if (pausedAtEntry && !renderTail && !allowPaused) return null;
  // ORIGINAL-BUG P2-S02-R5-V01 (gated under Approved ROP2-B24): GameFrame_drawTimer @0x4511c/@0x457f8..0x45834 uses signed CLOCK_REALTIME samples for both display/alarm and expiry without clamping backward deltas to zero
  const extra = this._pollRoomTimerRenderExtra(pausedAtEntry, renderDeltaMs);
  if (extra !== 0) this._applyRoomTimerElapsed(extra);
  // GameFrame_drawTimer @0x4511c/@0x45120 stores the first-sample remaining
  // time at [sp, #0x68] and uses it for the 8 HUD digit blits (@0x4519c..0x4573c)
  // while sample 2 (@0x45800 -> [sp, #0x50]) drives expiry (@0x457c0..0x45834).
  const firstRemainMs = t.limitMs - t.elapsedMs;
  const capture = { sampledExpiryExtra: 0 };
  const wrappedClock = this._roomTimerWrappedClock(clock, pausedAtEntry, capture);
  const fired = this.pollTimer(0, wrappedClock, { allowSignedExtra: true });
  if (!pausedAtEntry && t.loaded && t.limitMs > 0 && !t.paused && capture.sampledExpiryExtra !== 0) this._applyRoomTimerElapsed(capture.sampledExpiryExtra);
  this._roomTimerPaintRemainMs = t.loaded && t.limitMs > 0 ? firstRemainMs : null;
  return fired;
}

/** @param {any} pausedAtEntry @param {any} renderDeltaMs @returns {any}
 * @this {any}
 */
export function _pollRoomTimerRenderExtraImpl(pausedAtEntry, renderDeltaMs) {
  let extra = !pausedAtEntry && Number.isFinite(renderDeltaMs) ? Math.floor(renderDeltaMs) : 0;
  if (extra < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_drawTimer:clamp-render-delta', { mapId: this.mapId, renderDeltaMs: extra })) {
    extra = 0;
  }
  return extra;
}

/** @param {any} extraMs @returns {any}
 * @this {any}
 */
export function _applyRoomTimerElapsedImpl(extraMs) {
  const t = this.game.timer2;
  t.elapsedMs += extraMs;
  this._roomTimerRenderPrechargedMs = (Number.isFinite(this._roomTimerRenderPrechargedMs) ? this._roomTimerRenderPrechargedMs : 0) + extraMs;
}

/** @param {any} clock @param {any} pausedAtEntry @param {any} capture @returns {any}
 * @this {any}
 */
export function _roomTimerWrappedClockImpl(clock, pausedAtEntry, capture) {
  return pausedAtEntry || clock === null ? null : (() => {
    let callIdx = 0;
    return () => {
      const v = typeof clock === 'function' ? clock() : (Number.isFinite(clock) ? clock : 0);
      let sample = Number.isFinite(v) ? Math.floor(v) : 0;
      if (sample < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_drawTimer:clamp-expiry-sample', { mapId: this.mapId, rawSample: sample })) {
        sample = 0;
      }
      if (callIdx === 0) capture.sampledExpiryExtra = sample;
      callIdx += 1;
      return sample;
    };
  })();
}

/** @param {any} [mode] @param {any} [clock] @param {any} [opts] @returns {any}
 * @this {any}
 */
export function pollTimerImpl(mode = 0, clock = null, { allowSignedExtra = false } = {}) {
  this._lastTimerPollDispatched = false;
  this._lastTimerPollRemainMs = null;
  const t = this.game.timer2;
  if (!t.loaded || t.limitMs === 0) return null; // @0x45140-0x4515c guards
  const remainMs = t.limitMs - t.elapsedMs;
  this._lastTimerPollRemainMs = remainMs;
  const pendingElapsedMs = t.elapsedMs;
  const entryElapsedMs = pendingElapsedMs;
  const sampleExtra = () => {
    if (t.paused) return 0;
    const v = typeof clock === 'function' ? clock() : (Number.isFinite(clock) ? clock : 0);
    const floored = Number.isFinite(v) ? Math.floor(v) : 0;
    if (allowSignedExtra) {
      if (floored < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_drawTimer:clamp-signed-extra', { mapId: this.mapId, extra: floored })) {
        return 0;
      }
      return floored;
    }
    return floored > 0 ? floored : 0;
  };
  const expiryElapsedMs = entryElapsedMs + sampleExtra();
  let fired = null;
  let dispatched = false;
  if (mode === 0 && t.tickAlarmMinutes !== -1 && remainMs < t.tickAlarmMinutes * 60000) {
    const minutes = t.tickAlarmMinutes;
    const eventId = t.tickAlarmEventId;
    fired = 'alarm';
    t.tickAlarmMinutes = -1;
    // ORIGINAL-BUG P2-S02-R5-V02 (gated under Approved ROP2-B24): GameFrame_drawTimer @0x4579c calls TimerPause(1) (@0x43104) for a signed third realtime sample before dispatching the alarm chunk (@0x457b0)
    this.pauseGameTimer(true, clock); // S02-R4-01: GameFrame_TimerPause(1) @0x4579c samples MC_knlCurrentTime @0x43104
    t.tickAlarmEventId = -1; // @0x457bc (KeyReleased cursor-latch drop is presentation-side)
    const rawAlarmRemainMs = t.limitMs - t.elapsedMs;
    const alarmRemainMs = rawAlarmRemainMs < 0
      && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_drawTimer:clamp-alarm-remain', { mapId: this.mapId, alarmRemainMs: rawAlarmRemainMs })
      ? 0
      : rawAlarmRemainMs;
    this.effects.push({ type: 'timerAlarm', mapId: this.mapId, minutes, eventId, remainMs: alarmRemainMs });
    if (Number.isInteger(eventId) && eventId >= 0 && eventId <= 255) {
      if (this.dispatchEvent(ROP2_TRIGGER_ENTRY, eventId)) dispatched = true; // @0x457ac checkAndDoEvent(-1, evt)
    }
    // S05-14: GameFrame_drawTimer @0x457b4..0x457b8 invokes GameFrame_KeyReleased(-5)
    // immediately after dispatching the warning event.
    try {
      this.onTimerAlarm?.({ minutes, eventId, remainMs: alarmRemainMs });
    } catch { /* expected: host onTimerAlarm callback may throw; the timer poll outcome stands */ }
  }
  if (t.limitMs > 0 && expiryElapsedMs >= t.limitMs) {
    // The compare uses the SECOND clock sample (@0x45800) while the digits
    // and alarm used the entry sample; alarm + expiry can both fire in one
    // call. `t.limitMs > 0` re-check: if the alarm chunk itself stopped the
    // timer (no corpus chunk does), the dead timer must not expire.
    // ME-3: the entry-sampled remain (<= 0 here) is the zero frame the
    // native draws BEFORE the @0x457c0 tail in this same call — leave it
    // for the next overlay pass (takeTimerExpiryPaint, exactly once).
    this._timerExpiryPaint = { remainMs };
    if (this._fireRoP2TimerExpiry()) dispatched = true;
    fired = fired === 'alarm' ? 'alarm+expiry' : 'expiry';
  }
  this._lastTimerPollDispatched = dispatched;
  return fired;
}

/**
 * ME-3 one-shot consume: the expiring render-path poll's entry-sampled
 * remain ({ remainMs } <= 0, paints as 00:00:00), or null when no expiry
 * is pending paint. Each arm paints at most once; a fresh op28 arm
 * supersedes a pending one (the expiry tail itself runs through TimerOff,
 * which must NOT clear it). Session-level, never saved.
  * @this {any}
 */
export function takeTimerExpiryPaintImpl() {
  const one = this._timerExpiryPaint;
  this._timerExpiryPaint = null;
  return one;
}

/** @this {any} */
export function roomTimerPaintRemainMsImpl() {
  return this._roomTimerPaintRemainMs;
}

/* The expiry tail @0x457d4-0x457f4: bit 44 (0x2c) := 1, TimerOff, then
 *  tail-call checkAndDoEvent(-1, 13). Pack constants come from
 *  ROP2_PACK.timer — NEVER RoP1's 110/11. */
/** @this {any} */
export function _fireRoP2TimerExpiryImpl() {
  const packTimer = this.gamePack?.timer;
  if (!packTimer) throw new PackError('ROP2_VM', 'RoP2 timer expiry: pack descriptor has no timer block');
  setSwitchEvent(this.game, packTimer.expiryEventBit, 1);
  this._timerOffRoP2();
  this.effects.push({ type: 'timerExpiry', mapId: this.mapId, eventBit: packTimer.expiryEventBit });
  if (this.pendingMinigame !== null) {
    const slot = this.pendingMinigame.slot;
    this.pendingMinigame = null;
    this.wait = null;
    this.funcQueue = [];
    this.effects.push({ type: 'minigameAbort', mapId: this.mapId, slot, via: 'timerExpiry' });
  }
  if (this.wait === 'minigame') {
    // MiniGame_Render's drawTimer(1) still tail-calls checkAndDoEvent: the
    // expired chapter kills the parked op20 handoff exactly like
    // EventMgr_initTemp @0x3fa78 discards a script tail.
    const slot = this.pendingRequest?.slot ?? null;
    this.pendingRequest = null;
    this.wait = null;
    this.funcQueue = [];
    this.effects.push({ type: 'minigameAbort', mapId: this.mapId, slot, via: 'timerExpiry' });
  }
  return this.dispatchEvent(ROP2_TRIGGER_ENTRY, packTimer.expiryChunk);
}

/**
 * QA/host seam (overrides RoP1's fireTimerExpiry, which hard-codes bit 110 /
 * chunk 11): may only fire when the VM's OWN clock has actually reached
 * zero — never as a door-verb façade. Keeps the base room-idle precondition.
  * @this {any}
 */
export function fireTimerExpiryImpl() {
  this.throwIfBlocked();
  if (this.wait !== null || this.funcQueue.length > 0) {
    throw new PackError('ROP2_VM', `fireTimerExpiry: event busy (wait=${this.wait}, queued=${this.funcQueue.length})`);
  }
  const t = this.game.timer2;
  if (!(t.limitMs > 0 && t.elapsedMs >= t.limitMs)) {
    throw new PackError('ROP2_VM', 
      `fireTimerExpiry: the VM chapter clock has not reached zero (limitMs=${t.limitMs}, elapsedMs=${t.elapsedMs}); advance it honestly first (tick/advanceGameClock/waitTimer)`,
    );
  }
  return this._fireRoP2TimerExpiry();
}

/*
 * EventMgr @0x39570 `_eventManager[0x370]`: world input is accepted only
 * while the map-title banner counter is NEGATIVE (bit 0x80 set,
 * `tst #0x80` @0x44d78). op48 starts the banner (step 0 → every key/tap
 * swallowed, cursor hidden); the drawTitle step edge, movie skip and map
 * load restore -1.
 */
/** @this {any} */
export function worldInputEnabledImpl() {
  return (this.game.titleBannerStep | 0) < 0;
}
