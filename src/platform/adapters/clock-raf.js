// @ts-check
/**
 * `requestAnimationFrame` `ClockPort` adapter & visibility-aware rAF pump
 * (`E5` §2.3–2.4, `BUG-20` hidden-tab zero-spin discipline).
 */

import { createClockPort } from '../contracts/ports.js';

/**
 * Create a frozen `ClockPort` backed by `performance.now` / `requestAnimationFrame`
 * / `setTimeout` (all injectable for deterministic headless tests).
 * @param {{
 *   win?: any,
 *   now?: (() => number) | null,
 *   raf?: ((cb: (nowMs: number) => void) => any) | null,
 *   caf?: ((handle: any) => void) | null,
 *   setTimer?: ((fn: () => void, ms: number) => any) | null,
 *   clearTimer?: ((handle: any) => void) | null,
 * }} [options]
 * @returns {import('../contracts/ports.js').ClockPort}
 */
export function createRafClockPort({
  win = null,
  now = null,
  raf = null,
  caf = null,
  setTimer = null,
  clearTimer = null,
} = {}) {
  const scope = win ?? (typeof window !== 'undefined' ? window : globalThis);
  const nowFn = now
    ?? (typeof scope?.performance?.now === 'function'
      ? () => scope.performance.now()
      : () => Date.now());
  const setTimerFn = setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimerFn = clearTimer ?? ((handle) => clearTimeout(handle));
  const rafFn = raf
    ?? (typeof scope?.requestAnimationFrame === 'function'
      ? (cb) => scope.requestAnimationFrame(cb)
      : (cb) => setTimerFn(() => cb(nowFn()), 16));
  const cafFn = caf
    ?? (typeof scope?.cancelAnimationFrame === 'function'
      ? (id) => scope.cancelAnimationFrame(id)
      : (id) => clearTimerFn(id));

  return createClockPort({
    now: () => nowFn(),
    requestFrame: (cb) => rafFn(cb),
    cancelFrame: (handle) => cafFn(handle),
    scheduleDeferred(cb, delayMs = 0) {
      let active = true;
      const handle = setTimerFn(() => {
        if (!active) return;
        active = false;
        cb();
      }, Math.max(0, Number(delayMs) || 0));
      return () => {
        if (!active) return;
        active = false;
        clearTimerFn(handle);
      };
    },
  });
}

/**
 * Visibility-aware rAF pump (`BUG-20`): cancels pending rAF handles while
 * hidden and resets `lastMs` on resume so background intervals never cause a
 * giant catch-up burst.
 * @param {{
 *   clock?: import('../contracts/ports.js').ClockPort,
 *   onFrame?: (dtMs: number, nowMs: number) => void,
 *   isHidden?: () => boolean,
 *   maxDtMs?: number,
 * }} [options]
 */
export function createRafPump({
  clock,
  onFrame,
  isHidden = () => false,
  maxDtMs = 250,
} = {}) {
  let running = false;
  let rafHandle = null;
  let lastMs = null;

  const scheduleNext = () => {
    if (!running || rafHandle !== null || isHidden()) return;
    rafHandle = clock.requestFrame((nowMs) => {
      rafHandle = null;
      if (!running || isHidden()) {
        lastMs = null;
        return;
      }
      const dt = lastMs === null ? 0 : Math.min(Math.max(0, nowMs - lastMs), maxDtMs);
      lastMs = nowMs;
      onFrame(dt, nowMs);
      scheduleNext();
    });
  };

  return Object.freeze({
    isRunning: () => running,
    start() {
      if (running) return;
      running = true;
      lastMs = null;
      scheduleNext();
    },
    pause() {
      if (rafHandle !== null) {
        clock.cancelFrame(rafHandle);
        rafHandle = null;
      }
      lastMs = null;
    },
    resume() {
      if (!running) return;
      lastMs = null;
      scheduleNext();
    },
    stop() {
      running = false;
      if (rafHandle !== null) {
        clock.cancelFrame(rafHandle);
        rafHandle = null;
      }
      lastMs = null;
    },
  });
}
