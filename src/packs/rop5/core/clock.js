// @ts-check
/**
 * Pack-5 pure core clock — phase-locked 33 ms cadence, canvas/DOM-free.
 *
 * Semantics mirror the host deadline loop verified in
 * `tests/unit/rop5/rop5-host-runtime.test.js`: the first poll (and the first
 * poll after `resetAnchor()`/`resume()`) fires unpaced and anchors, a
 * sub-period poll skips, a due poll advances the anchor by exactly one
 * `frameMs` (phase-locked, never to `nowMs`), and a stall or backwards jump
 * re-anchors with exactly one step — never a catch-up burst.
 *
 * Boot `0 ms` note: an unconditional `step(0)` consumes the anchor, so the
 * following `poll(10)` correctly skips and `poll(33)` steps.
 */

/** Canonical Pack-5 frame rate (fps). */
export const ROP5_FPS = 30;
/** Canonical Pack-5 frame interval (ms). */
export const ROP5_FRAME_MS = 33;
/** Stall threshold (ms): at/after this gap the clock re-anchors (1 step). */
export const ROP5_STALL_RESET_MS = 250;

/**
 * @typedef {(tick: number, nowMs: number | null) => void} Rop5ClockOnTick
 */

/**
 * @typedef {object} Rop5ClockPollResult
 * @property {boolean} stepped
 * @property {number} tick
 * @property {boolean} reanchored
 */

/**
 * @typedef {object} Rop5ClockOptions
 * @property {number} [frameMs]
 * @property {number} [stallResetMs]
 */

/**
 * @typedef {object} Rop5ClockSnapshot
 * @property {number} tick
 * @property {number | null} anchorMs
 * @property {number | null} lastStepMs
 * @property {boolean} paused
 * @property {number} frameMs
 * @property {number} stallResetMs
 */

/**
 * @typedef {object} Rop5Clock
 * @property {number} tick
 * @property {boolean} paused
 * @property {number | null} anchorMs
 * @property {number} frameMs
 * @property {() => void} resetAnchor
 * @property {(nowMs: number, onTick?: Rop5ClockOnTick | null) => Rop5ClockPollResult} poll
 * @property {(nowMs: number, onTick?: Rop5ClockOnTick | null) => Rop5ClockPollResult} step
 * @property {() => void} pause
 * @property {() => void} resume
 * @property {() => void} reset
 * @property {() => Readonly<Rop5ClockSnapshot>} snapshot
 */

/**
 * @typedef {object} Rop5Timer
 * @property {number} elapsed
 * @property {number} remaining
 * @property {number} duration
 * @property {boolean} done
 * @property {number} progress
 * @property {() => boolean} tick
 * @property {() => void} reset
 */

/**
 * Normalize `frameMs`: finite and `> 0`, else the canonical default.
 * @param {number} frameMs
 * @returns {number}
 */
function normalizeFrameMs(frameMs) {
  return Number.isFinite(frameMs) && frameMs > 0 ? frameMs : ROP5_FRAME_MS;
}

/**
 * Normalize `stallResetMs`: finite and `>= effFrameMs`, else the canonical
 * default raised to `effFrameMs` when the frame interval exceeds it (so the
 * `stallResetMs >= frameMs` invariant always holds).
 * @param {number} stallResetMs
 * @param {number} effFrameMs
 * @returns {number}
 */
function normalizeStallResetMs(stallResetMs, effFrameMs) {
  if (Number.isFinite(stallResetMs) && stallResetMs >= effFrameMs) return stallResetMs;
  return Math.max(ROP5_STALL_RESET_MS, effFrameMs);
}

/**
 * Create a phase-locked Pack-5 clock.
 * @param {Rop5ClockOptions} [options]
 * @returns {Rop5Clock}
 */
export function createRoP5Clock(options = {}) {
  const { frameMs = ROP5_FRAME_MS, stallResetMs = ROP5_STALL_RESET_MS } = options ?? {};
  const effFrameMs = normalizeFrameMs(frameMs);
  const effStallResetMs = normalizeStallResetMs(stallResetMs, effFrameMs);

  let tick = 0;
  /** @type {number | null} */
  let anchorMs = null;
  /** @type {number | null} */
  let lastStepMs = null;
  let paused = false;

  function resetAnchor() {
    anchorMs = null;
  }

  /**
   * Commit one tick and notify.
   * @param {number} nowMs
   * @param {Rop5ClockOnTick | null | undefined} onTick
   * @param {boolean} reanchored
   * @returns {Rop5ClockPollResult}
   */
  function commitTick(nowMs, onTick, reanchored) {
    tick += 1;
    onTick?.(tick, nowMs);
    return { stepped: true, tick, reanchored };
  }

  /**
   * @param {number} nowMs
   * @param {Rop5ClockOnTick | null | undefined} [onTick]
   * @returns {Rop5ClockPollResult}
   */
  function poll(nowMs, onTick) {
    if (paused || !Number.isFinite(nowMs)) return { stepped: false, tick, reanchored: false };
    const anchor = anchorMs;
    if (anchor === null) {
      anchorMs = nowMs;
      lastStepMs = nowMs;
      return commitTick(nowMs, onTick, true);
    }
    const elapsed = nowMs - anchor;
    if (elapsed >= 0 && elapsed < effFrameMs) return { stepped: false, tick, reanchored: false };
    if (elapsed < 0 || elapsed >= effStallResetMs) {
      anchorMs = nowMs;
      lastStepMs = nowMs;
      return commitTick(nowMs, onTick, true);
    }
    anchorMs = anchor + effFrameMs;
    lastStepMs = nowMs;
    return commitTick(nowMs, onTick, false);
  }

  /**
   * Unconditional single-tick advance (even while paused).
   * @param {number} nowMs
   * @param {Rop5ClockOnTick | null | undefined} [onTick]
   * @returns {Rop5ClockPollResult}
   */
  function step(nowMs, onTick) {
    if (Number.isFinite(nowMs)) {
      lastStepMs = nowMs;
      if (anchorMs === null) anchorMs = nowMs;
    }
    tick += 1;
    onTick?.(tick, lastStepMs);
    return { stepped: true, tick, reanchored: false };
  }

  function pause() {
    paused = true;
  }

  function resume() {
    paused = false;
    resetAnchor();
  }

  function reset() {
    tick = 0;
    anchorMs = null;
    lastStepMs = null;
    paused = false;
  }

  /** @returns {Readonly<Rop5ClockSnapshot>} */
  function snapshot() {
    return Object.freeze({
      tick,
      anchorMs,
      lastStepMs,
      paused,
      frameMs: effFrameMs,
      stallResetMs: effStallResetMs,
    });
  }

  return {
    get tick() { return tick; },
    get paused() { return paused; },
    get anchorMs() { return anchorMs; },
    get frameMs() { return effFrameMs; },
    resetAnchor,
    poll,
    step,
    pause,
    resume,
    reset,
    snapshot,
  };
}

/**
 * Create a tick-count timer.
 * @param {number} durationTicks
 * @returns {Rop5Timer}
 */
export function createTimer(durationTicks) {
  const duration = Number.isFinite(durationTicks) ? Math.max(0, Math.floor(durationTicks)) : 0;
  let elapsed = 0;
  return {
    get elapsed() { return elapsed; },
    get remaining() { return Math.max(0, duration - elapsed); },
    get duration() { return duration; },
    get done() { return elapsed >= duration; },
    get progress() { return duration === 0 ? 1 : elapsed / duration; },
    tick() {
      if (elapsed < duration) elapsed += 1;
      return elapsed >= duration;
    },
    reset() {
      elapsed = 0;
    },
  };
}
