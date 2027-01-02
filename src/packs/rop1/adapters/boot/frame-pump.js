// @ts-check
/**
 * Boot frame-pump start/cancel and splash entry.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { bootRuntimeOf, callLane } from './shared.js';

/**
 * @param {any} c
 * @returns {((now: number) => void) | null}
 */
function framePumpOf(c) {
  const candidates = [c?.ports?.frameLoop, c?.api?.frameLoop, c?.runtime?.frameLoop, c?.frameLoop];
  for (const candidate of candidates) {
    if (typeof candidate === 'function') return candidate;
  }
  return null;
}

/**
 * @param {any} c
 * @returns {((callback: any) => any) | null}
 */
function requestFrameOf(c) {
  const injected = c?.runtime?.requestAnimationFrame ?? c?.ports?.requestAnimationFrame ?? null;
  if (typeof injected === 'function') return injected;
  try {
    if (typeof requestAnimationFrame !== 'function') return null;
    return (callback) => requestAnimationFrame(callback);
  } catch {
    /* expected: restricted harness denies the rAF global */
    return null;
  }
}

/**
 * @param {any} c
 * @returns {((handle: any) => void) | null}
 */
function cancelFrameOf(c) {
  const injected = c?.runtime?.cancelAnimationFrame ?? c?.ports?.cancelAnimationFrame ?? null;
  if (typeof injected === 'function') return injected;
  try {
    if (typeof cancelAnimationFrame !== 'function') return null;
    return (handle) => cancelAnimationFrame(handle);
  } catch {
    /* expected: restricted harness denies the cAF global */
    return null;
  }
}

/**
 * Cancel this lane's pending frame handle (never throws).
 * @param {any} c
 * @param {any} runtime
 * @returns {boolean}
 */
export function cancelBootFrame(c, runtime) {
  const handle = runtime.frameHandle;
  runtime.frameHandle = null;
  if (handle === null || handle === undefined) return false;
  const cancel = cancelFrameOf(c);
  if (typeof cancel !== 'function') return false;
  try {
    cancel(handle);
  } catch {
    /* expected: inert/stub scheduler rejects cancellation */
    return false;
  }
  return true;
}

/**
 * Start the App's `requestAnimationFrame(frameLoop)` hand-off. The pump lane
 * re-arms itself; the wrapper stops re-entry after teardown so a cleaned-up
 * host cannot keep a guest frame loop alive.
 * @param {any} c
 * @returns {any}
 */
function startFramePump(c) {
  const runtime = bootRuntimeOf(c);
  cancelBootFrame(c, runtime);
  runtime.pumpStopped = false;
  const pump = framePumpOf(c);
  if (!pump) return null;
  const request = requestFrameOf(c);
  if (typeof request !== 'function') return null;
  const handle = request(/** @param {any} now */ (now) => {
    if (runtime.pumpStopped) return;
    pump(now);
  });
  runtime.frameHandle = handle ?? null;
  runtime.pumpStarted = true;
  return handle;
}

/**
 * Enter the startup splash, then start the frame pump (app.js order:
 * `enterStartupSplash(token); requestAnimationFrame(frameLoop);`).
 * @param {any} c
 * @param {number} token
 * @returns {any}
 */
export function startBootSplash(c, token) {
  callLane(c, 'enterStartupSplash', token);
  return startFramePump(c);
}
