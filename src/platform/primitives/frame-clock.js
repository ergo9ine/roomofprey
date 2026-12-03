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
 * Create a deterministic frame accumulator converting wall delta-ms into whole
 * native frames.
 * @param {{ gameTickMs?: number | (() => number) }} [ctx]
 * @param {{ fixed?: boolean, defaultTickMs?: number, earlyAdmitMs?: number }} [options]
 */
export function makeFrameClock(ctx = {}, options = {}) {
  const fixed = options.fixed ?? false;
  const defaultTickMs = Number.isFinite(options.defaultTickMs) && options.defaultTickMs > 0
    ? options.defaultTickMs
    : DEFAULT_TICK_MS;
  const earlyAdmitMs = Number.isFinite(options.earlyAdmitMs) && options.earlyAdmitMs >= 0
    ? options.earlyAdmitMs
    : DEFAULT_EARLY_ADMIT_MS;
  let customTickMs = null;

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
