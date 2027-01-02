// @ts-check
/** RoP2 ctx countdown — `MiniGame_TimerSet 0x64d54` / `MiniGame_TimerPause
 *  0x64ccc` byte-model (spec-port §Timer model; contract TIMER_DURATION_MS).
 *
 *  ctx layout: +0x40 u64 duration, +0x48 u64 start stamp, +0x50 u64 accumulated
 *  consumed, +0x58 paused flag. TimerSet writes duration, start=now, accum=0
 *  and then PAUSES (0x64d6c `... strd r0,r1,[r4,#0x40] ... / mov r0,#1 / b
 *  TimerPause`) so the countdown is inert until the intro card is dismissed;
 *  the intro gate calls `resume()` (= TimerPause(0)) only for slots 4/6/8/9
 *  (KeyProc 0x680a4..0x68130). Pause adds (now − start) into accum (0x64d14);
 *  resume resets start=now. remaining = duration − accum − (paused?0:now−start)
 *  (0x66f3c `adds r2,r2,r8 / subs r2,r2,sl / subs r2,r2,r0`).
 *
 *  This is the FAMILY timer; the room/gas countdown is a separate GameFrame
 *  timer the host owns (Render RESUMES it whenever popup==play, 0x68790).
 */

/**
 * @param {number} [nowMs]
 * @returns {import('./contract.js').CtxTimer}
 */
export function createCtxTimer(nowMs = 0) {
  let lastNow = nowMs; // every reading stamps the clock (MC_knlCurrentTime)
  /** @type {import('./contract.js').CtxTimer} */
  const t = {
    durationMs: 0,
    startMs: nowMs,
    accumMs: 0,
    paused: true, // TimerSet ends by pausing; also the state before any set()
    set(durationMs, now = nowMs, pauseNow = now) { // MiniGame_TimerSet @0x64d54
      if (!Number.isFinite(durationMs) || durationMs < 0) throw new RangeError(`timer: bad duration ${durationMs}`);
      t.durationMs = durationMs;
      t.startMs = now;
      t.accumMs = 0;
      t.paused = false; // 0x64d78 strb 0,[+0x58] before the pause call
      // 0x64d94 tail-calls TimerPause(1), which samples currentTime again at
      // 0x64d18 and banks (second sample - start) into +0x50. `pauseNow` is
      // that independent read.
      t.pause(Number.isFinite(pauseNow) ? pauseNow : now); // `mov r0,#1 / b #0x64ccc`
      return t;
    },
    pause(now = lastNow) { // TimerPause(1) @0x64ccc: accum += now − start
      if (Number.isFinite(now)) lastNow = now;
      if (!t.paused) { t.accumMs += lastNow - t.startMs; t.paused = true; }
      return t;
    },
    resume(now = lastNow) { // TimerPause(0): start = now, running again
      if (Number.isFinite(now)) lastNow = now;
      // 0x64cf0..0x64cf8 `ldrb r3,[r4,#0x58] / cmp r3,r0 / beq return`: an
      // already-running countdown keeps its start stamp.
      if (!t.paused) return t;
      t.startMs = lastNow; t.paused = false;
      return t;
    },
    remainingMs(now = lastNow) {
      if (Number.isFinite(now)) lastNow = now;
      const running = t.paused ? 0 : (lastNow - t.startMs);
      return t.durationMs - t.accumMs - running;
    },
    /** Raw-millisecond exhaustion. NOTE the native renderers do NOT end on
     *  this: they end on the displayed seconds reaching 0 (contract
     *  displaySeconds — remaining < 1000 ms). */
    expired(now = nowMs) { return t.remainingMs(now) <= 0; },
    /** Independent copy (the draw-plan dry run must never pause the live
     *  countdown through a SetPop it only previews). */
    clone() {
      const c = createCtxTimer(lastNow);
      c.durationMs = t.durationMs; c.startMs = t.startMs; c.accumMs = t.accumMs; c.paused = t.paused;
      return c;
    },
  };
  return t;
}
