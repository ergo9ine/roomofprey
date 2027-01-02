// @ts-check
/**
 * Gas-timer core: remaining, start/stop/pause/resume.
 *
 * Split from `src/packs/rop1/adapters/options-saves.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  rop1WallNow,
} from '../state.js';
import {
  packIdOf,
  timerClockNow,
  nativeMenuOf,
  minimapOf,
  quickSaveOwnsInput,
} from './shared.js';

/**
 * Remaining duration; only the pack-1 painter receives signed overdue time.
 * @param {any} c
 * @param {boolean} [forPaint]
 * @returns {number}
 */
export function timerRemainingMs(c, forPaint = false) {
  const state = c.state;
  const run = state.timers.timerRun;
  const pack1 = packIdOf(c) === 1;
  if (run.running) {
    // Approved ROP1-B122 (S18-02): the APK anchors gas with ftime/CLOCK_REALTIME and charges system-clock corrections as play; the pack-1 port samples a monotonic elapsed clock instead.
    const clockNow = pack1 ? timerClockNow(c) : rop1WallNow(c);
    const remaining = run.endsAt - clockNow;
    return forPaint && pack1 ? remaining : Math.max(0, remaining);
  }
  if (forPaint && pack1) return run.paintRemainingMs ?? run.remainingMs;
  return run.remainingMs;
}

/**
 * Host-owned native timer countdown (opcode 22 minutes countdown).
 * @param {any} c
 * @param {number} minutes
 * @param {any} token
 * @returns {void}
 */
export function startTimer(c, minutes, token) {
  const state = c.state;
  if (!Number.isInteger(minutes) || minutes <= 0) {
    stopTimer(c);
    return;
  }
  void token;
  // GameFrame_TimerOn 0x3d144 preserves the TimerPause bank at +0x18
  // while replacing the running anchor. TimerOff, not rearming, resets it.
  const pack1 = packIdOf(c) === 1;
  const bankedElapsedMs = pack1 ? (state.timers.timerRun.bankedElapsedMs ?? 0) : 0;
  const remainingMs = minutes * 60000 - bankedElapsedMs;
  // Approved ROP1-B122 (S18-02): keep the native banked remaining format, but anchor the pack-1 TimerOn 0x3d15c on the monotonic clock instead of ftime; packs 2-6 keep Date.now.
  const clockNow = pack1 ? timerClockNow(c) : rop1WallNow(c);
  state.timers.timerRun = {
    running: true,
    minutes,
    endsAt: clockNow + remainingMs,
    remainingMs,
    ...(pack1 ? { bankedElapsedMs } : {}),
  };
  state.timers.timerExpired = false;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function stopTimer(c) {
  const state = c.state;
  state.quicksave.pendingNativeQuickSave = null;
  state.menu.pendingNativeMenuOpen = null;
  state.timers.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
  state.timers.timerExpired = false;
}

/**
 * @param {any} c
 * @param {{ preserveKeys?: boolean } | null} [options]
 * @returns {void}
 */
export function pauseTimer(c, options = null) {
  const state = c.state;
  const preserveKeys = options?.preserveKeys === true;
  if (!preserveKeys) state.quicksave.pendingNativeQuickSave = null;
  state.timers.pendingRoomTimerResume = null;
  if (!preserveKeys) state.menu.pendingNativeMenuOpen = null;
  const beforePause = state.timers.timerRun;
  const running = beforePause;
  if (running.running) {
    // Approved ROP1-B122 (S18-02): the APK banks TimerPause 0x3d10c from ftime; the pack-1 port banks the same remaining span from the monotonic clock (packs 2-6 keep Date.now).
    const pauseNow = packIdOf(c) === 1 ? timerClockNow(c) : rop1WallNow(c);
    const paintRemainingMs = running.endsAt - pauseNow;
    const remainingMs = Math.max(0, paintRemainingMs);
    // TimerPause(1) 0x3d10c-0x3d128 banks only this running span. Use the
    // anchored remainder so loaded sub-minute limits and overdue rearms
    // keep their exact elapsed time, independent of the HUD minute marker.
    const banked = packIdOf(c) === 1
      ? {
        bankedElapsedMs: (running.bankedElapsedMs ?? 0)
          + (running.runningRemainingMs ?? running.remainingMs) - paintRemainingMs,
      } : {};
    // Native GameFrame_TimerPause(1) @0x3d0cc accumulates elapsed into
    // [G+0x18], and the paused GameFrame_drawTimer path @0x3d268 still
    // reaches the expiry tail @0x3d620 once elapsed >= limit: pausing an
    // armed clock at zero must not lose the room timeout. Only pack 1
    // ever consumes this latch (HUD, zero receipt, finish — all
    // pack-gated); other packs never read it, so their behavior is
    // unchanged.
    state.timers.timerRun = remainingMs === 0 && running.minutes > 0
      ? {
        ...running, ...banked, running: false, remainingMs, expiredWhilePaused: true,
        ...(packIdOf(c) === 1 ? { paintRemainingMs } : {}),
      }
      : { ...running, ...banked, running: false, remainingMs };
  }
  // TimerPause 0x3d0cc never touches GameFrame's admitted raw-key slot.
  if (preserveKeys && state.quicksave.pendingNativeQuickSave?.timer === beforePause) {
    state.quicksave.pendingNativeQuickSave = { ...state.quicksave.pendingNativeQuickSave, timer: state.timers.timerRun };
  }
  if (preserveKeys && state.menu.pendingNativeMenuOpen?.timer === beforePause) {
    state.menu.pendingNativeMenuOpen = { ...state.menu.pendingNativeMenuOpen, timer: state.timers.timerRun };
  }
}

/**
 * Central resume decision (pure): only the ordinary game return (no modal
 * owner) resumes the gas clock, once.
 * @param {{ menuOpen?: boolean, secondaryOpen?: boolean, mgOpen?: boolean, minimapOpen?: boolean, quickSaveOpen?: boolean }} [options]
 * @returns {boolean}
 */
export function shouldResumeTimer({
  menuOpen = false,
  secondaryOpen = false,
  mgOpen = false,
  minimapOpen = false,
  quickSaveOpen = false,
} = {}) {
  return !menuOpen && !secondaryOpen && !mgOpen && !minimapOpen && !quickSaveOpen;
}

/**
 * [audit-J2] minigame-gas-clock-never-resumes.
 * @param {any} c
 * @param {{ allowActiveMini?: boolean } | null} [options]
 * @returns {void}
 */
export function resumeTimer(c, options = null) {
  if (!timerModalClear(c, options)) return;
  const run = c.state.timers.timerRun;
  // Only Pack1 carries this bank. GameFrame_TimerPause 0x3d0e0-0x3d140
  // tests the armed limit, so zero/negative remaining time can resume too.
  const bankedTimer = run.bankedElapsedMs !== undefined;
  if (run.running || c.state.session.paused) return;
  if (!(run.remainingMs > 0 || (bankedTimer && run.minutes > 0))) return;
  rearmResumedTimer(c, run, bankedTimer);
}

/**
 * @param {any} c
 * @param {{ allowActiveMini?: boolean } | null} options
 * @returns {boolean}
 */
function timerModalClear(c, options) {
  const state = c.state;
  const mg = state.minigame.mg;
  const allowActiveMini = options?.allowActiveMini === true;
  return shouldResumeTimer({
    menuOpen: nativeMenuOf(c)?.isOpen?.() === true,
    secondaryOpen: state.secondary.secondary !== null,
    mgOpen: Boolean(mg && mg.miniPaused !== false) && !(allowActiveMini && mg?.miniPaused !== true),
    minimapOpen: minimapOf(c)?.isOpen?.() === true,
    quickSaveOpen: quickSaveOwnsInput(c),
  });
}

/**
 * @param {any} c
 * @param {any} run
 * @param {boolean} bankedTimer
 * @returns {void}
 */
function rearmResumedTimer(c, run, bankedTimer) {
  const remainingMs = bankedTimer ? (run.paintRemainingMs ?? run.remainingMs) : run.remainingMs;
  // Approved ROP1-B122 (S18-02): the APK re-anchors TimerPause(0) 0x3d140 from ftime; the pack-1 port re-anchors from the monotonic clock (packs 2-6 keep Date.now).
  const resumeNow = packIdOf(c) === 1 ? timerClockNow(c) : rop1WallNow(c);
  c.state.timers.timerRun = {
    ...run,
    running: true,
    endsAt: resumeNow + remainingMs,
    // Keep the signed span baseline separate from the clamped HUD value.
    ...(bankedTimer ? { runningRemainingMs: remainingMs } : {}),
  };
}
