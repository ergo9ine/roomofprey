// @ts-check
/**
 * Pack-1 policy seams, pure pointer/softkey helpers, and host clock/rAF seams.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { fireRop1Patch, isRop1PatchEnabled, resolveRop1Policy } from '../../domain/patches/host-policy.js';
import { QUICKSAVE_RETRY_MS, LEFT_SOFTKEY_ZONE } from './constants.js';

/**
 * Resolve the Pack-1 PatchPolicy in host order: explicit state override, then
 * the live session's effective policy, then the process-wide active policy.
 * @param {any} c
 * @returns {any}
 */
export function rop1PolicyOf(c) {
  return resolveRop1Policy(c);
}

/**
 * True when canonical Pack-1 patch `id` is enabled under the host policy.
 * Non-canonical ids (including compound strings) are rejected here so host
 * seams only ever gate the exact `/^ROP1-B\d+$/` contract.
 * @param {any} c
 * @param {string} id
 * @returns {boolean}
 */
export function rop1PatchEnabled(c, id) {
  return isRop1PatchEnabled(c, id);
}

/**
 * Emit structured `patchFired` telemetry for an enabled canonical Pack-1
 * patch. Emits only when enabled and never under `strict-original`; the
 * `visual` flag selects the state vs visual channel/path bank exactly like
 * `GameSession.firePatch(id, site, detail, visual)`.
 * @param {any} c
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @param {boolean} [visual]
 * @returns {boolean}
 */
export function rop1FirePatch(c, id, site, detail = null, visual = false) {
  return fireRop1Patch(c, id, site, detail, visual);
}

/**
 * Bounded same-plan quicksave retry gate (pure, testable).
 * @param {number} nowMs
 * @param {number} lastRetryMs
 * @returns {boolean}
 */
export function quickSaveRetryDue(nowMs, lastRetryMs) {
  const now = Number(nowMs);
  const last = Number(lastRetryMs);
  if (!Number.isFinite(now)) return false;
  if (!Number.isFinite(last)) return true;
  return now - last >= QUICKSAVE_RETRY_MS;
}

/**
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function isLeftSoftkeyPoint(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return x >= LEFT_SOFTKEY_ZONE.x0 && x <= LEFT_SOFTKEY_ZONE.x1
    && y >= LEFT_SOFTKEY_ZONE.y0 && y <= LEFT_SOFTKEY_ZONE.y1;
}

/**
 * Wrapper margin clamp (MainActivity$GameSurface.onTouchEvent): every surface
 * touch outside the canvas is clamped into 0..239 / 0..399. Returns the
 * integer clamped point, or null when unprojectable. Pure.
 * @param {number} x
 * @param {number} y
 * @returns {{ x: number, y: number } | null}
 */
export function clampTouchToFrame(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    x: Math.min(239, Math.max(0, Math.floor(x))),
    y: Math.min(399, Math.max(0, Math.floor(y))),
  };
}

/**
 * Native input has no mouse-button analogue: only primary (button 0) presses
 * are admitted. Pure.
 * @param {any} event
 * @returns {boolean}
 */
export function isPrimaryPointerButton(event) {
  return !!event && event.button === 0;
}

/**
 * Host wall-clock sample. Honors an injected `c.runtime.dateNow` /
 * `c.ports.dateNow` first, then an injected `c.Date` double's `now`, and
 * finally the real wall clock. Pure.
 * @param {any} c
 * @returns {number}
 */
export function rop1WallNow(c) {
  const nowFn = c?.runtime?.dateNow ?? c?.ports?.dateNow;
  if (typeof nowFn === 'function') return nowFn();
  if (typeof c?.Date?.now === 'function') return c.Date.now();
  return Date.now();
}

/**
 * Host performance-clock sample. Honors an injected `c.runtime.perfNow` /
 * `c.ports.perfNow`, then an injected `c.performance.now`, then the global
 * `performance.now`, and finally falls back to `rop1WallNow(c)`. Pure.
 * @param {any} c
 * @returns {number}
 */
export function rop1PerfNow(c) {
  const perfFn = c?.runtime?.perfNow ?? c?.ports?.perfNow;
  if (typeof perfFn === 'function') return perfFn();
  if (typeof c?.performance?.now === 'function') return c.performance.now();
  if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') {
    return performance.now();
  }
  return rop1WallNow(c);
}

/**
 * Host animation-frame request seam. Honors an injected
 * `c.runtime.requestAnimationFrame` / `c.ports.requestAnimationFrame`, then a
 * host-level/`c.win`/global `requestAnimationFrame`. Returns the scheduler
 * receipt, or `null` when the host has no frame clock. Pure.
 * @param {any} c
 * @param {(...args: any[]) => any} callback
 * @returns {any}
 */
export function rop1RequestFrame(c, callback) {
  const raf = c?.runtime?.requestAnimationFrame ?? c?.ports?.requestAnimationFrame
    ?? c?.requestAnimationFrame ?? c?.win?.requestAnimationFrame
    ?? (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
  if (typeof raf === 'function') return raf(callback);
  return null;
}
