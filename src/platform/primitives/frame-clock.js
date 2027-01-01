// @ts-check
/**
 * Pure fixed-step frame clock accumulator (`E5` §2.3, `E10` §2.2).
 *
 * Preserves the native MIDAS `timerLoop` early-admit semantics (callbacks
 * arriving up to 9 ms before the 50 ms deadline advance one clean frame
 * without negative carry debt).
 */

/** Default native 20 fps frame interval (ms). */
export const DEFAULT_TICK_MS = 50;

/** Default MIDAS early-admit tolerance window (ms). */
export const DEFAULT_EARLY_ADMIT_MS = 10;

/**
 * @typedef {object} FrameClock
 * @property {number} tickMs
 * @property {number} frames
 * @property {number} carry
 * @property {number} tick
 * @property {(dtMs: number, onDue?: (frameIndex: number) => void) => number} advance
 * @property {(onDue?: (frameIndex: number) => void) => number} step
 * @property {() => void} reset
 */

/**
 * Create a deterministic frame accumulator converting wall delta-ms into whole
 * native frames.
 * @param {{ gameTickMs?: number | (() => number) }} [ctx]
 * @param {{ fixed?: boolean, defaultTickMs?: number, earlyAdmitMs?: number }} [options]
 * @returns {FrameClock}
 */
export function makeFrameClock(ctx = {}, options = {}) {
  const fixed = options.fixed ?? false;
  const requestedTickMs = options.defaultTickMs;
  const defaultTickMs = requestedTickMs !== undefined && Number.isFinite(requestedTickMs) && requestedTickMs > 0
    ? requestedTickMs
    : DEFAULT_TICK_MS;
  const requestedEarlyAdmitMs = options.earlyAdmitMs;
  const earlyAdmitMs = requestedEarlyAdmitMs !== undefined && Number.isFinite(requestedEarlyAdmitMs) && requestedEarlyAdmitMs >= 0
    ? requestedEarlyAdmitMs
    : DEFAULT_EARLY_ADMIT_MS;
  /** @type {number | null} */
  let customTickMs = null;

  /** @type {FrameClock} */
  const clock = {
    get tickMs() {
      if (customTickMs !== null) return customTickMs;
      if (fixed) return defaultTickMs;
      if (typeof ctx?.gameTickMs === 'function') {
        const v = ctx.gameTickMs();
        if (Number.isFinite(v) && v > 0) return v;
      }
      if (typeof ctx?.gameTickMs === 'number' && Number.isFinite(ctx.gameTickMs) && ctx.gameTickMs > 0) {
        return ctx.gameTickMs;
      }
      return defaultTickMs;
    },
    set tickMs(val) {
      customTickMs = val;
    },
    frames: 0,
    carry: 0,
    get tick() { return clock.frames; },
    /** Run `onDue(frameIndex)` once per due frame; returns the count run. */
    advance(dtMs, onDue) {
      if (!Number.isFinite(dtMs) || dtMs <= 0) return 0;
      const target = clock.tickMs;
      if (earlyAdmitMs > 0 && clock.carry === 0 && dtMs < target && dtMs + earlyAdmitMs > target) {
        clock.frames += 1;
        if (onDue) onDue(clock.frames);
        return 1;
      }
      clock.carry += dtMs;
      let run = 0;
      while (clock.carry >= target) {
        clock.carry -= target;
        clock.frames += 1;
        run += 1;
        if (onDue) onDue(clock.frames);
      }
      return run;
    },
    /** Step exactly one native frame regardless of accumulated carry. */
    step(onDue) {
      clock.frames += 1;
      if (onDue) onDue(clock.frames);
      return 1;
    },
    /** Clear carry and frame counter. */
    reset() {
      clock.frames = 0;
      clock.carry = 0;
    },
  };
  return clock;
}
