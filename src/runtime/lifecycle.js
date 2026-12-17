// @ts-check
/**
 * Shared page-lifecycle + frame/interval schedulers (Rewrite Wave 1 Step 1A).
 *
 * `bindRuntimeLifecycle` unifies `visibilitychange`, `pagehide`, `pageshow`,
 * `blur`, `focus`, `resize`, `online`, and `offline` behind one `AbortSignal` /
 * `ResourceScope` with deduplicated hidden/visible transitions and idempotent
 * disposal. The two loop builders mirror the verified Pack 5 deadline pacing
 * and the dynamic interval used by the shared hosts.
 */

import { shouldSkipVisibleBlurForFocusLoss } from './shell.js';

/**
 * Bind page lifecycle hooks onto `win` / `doc`.
 * @param {{
 *   win?: any,
 *   doc?: any,
 *   packId?: number | null,
 *   onHidden?: () => void,
 *   onVisible?: () => void,
 *   onResize?: () => void,
 *   onPageHide?: () => void,
 *   onPageShow?: () => void,
 *   onOnline?: () => void,
 *   onOffline?: () => void,
 *   scope?: any,
 * }} [options]
 * @returns {{
 *   isHidden: () => boolean,
 *   probeInitialVisibility: () => void,
 *   triggerHide: () => void,
 *   triggerShow: () => void,
 *   dispose: () => void,
 * }}
 */
export function bindRuntimeLifecycle(options = {}) {
  const win = options.win ?? null;
  const doc = options.doc ?? null;
  const packId = Number.isInteger(options.packId) ? options.packId : null;
  const scope = options.scope ?? null;
  const controller = new AbortController();
  const { signal } = controller;
  let disposed = false;
  /** @type {any} */
  let lastPageHideEvent = null;
  /** @type {any} */
  let lastPageShowEvent = null;

  const readHidden = () => Boolean(doc && (doc.hidden === true || doc.visibilityState === 'hidden'));
  let hidden = readHidden();
  /** @type {boolean | null} */
  let lastEmitted = hidden ? null : false;

  /** @param {boolean} nextHidden @returns {void} */
  function setHidden(nextHidden) {
    if (disposed) return;
    const next = nextHidden === true;
    if (next === hidden && next === lastEmitted) return;
    hidden = next;
    if (next === lastEmitted) return;
    lastEmitted = next;
    if (next) options.onHidden?.();
    else options.onVisible?.();
  }

  function handleVisibility() {
    setHidden(readHidden());
  }

  function handleBlur() {
    if (shouldSkipVisibleBlurForFocusLoss(packId, doc)) return;
    setHidden(true);
  }

  function handleFocus() {
    if (doc?.hidden === true) return;
    setHidden(false);
  }

  /** @param {any} event @returns {void} */
  function handlePageHide(event) {
    if (event && event === lastPageHideEvent) return;
    lastPageHideEvent = event ?? null;
    setHidden(true);
    if (!disposed) options.onPageHide?.();
  }

  /** @param {any} event @returns {void} */
  function handlePageShow(event) {
    if (doc?.hidden === true) return;
    if (event && event === lastPageShowEvent) return;
    lastPageShowEvent = event ?? null;
    setHidden(false);
    if (!disposed) options.onPageShow?.();
  }

  function handleResize() {
    if (!disposed) options.onResize?.();
  }

  function handleOnline() {
    if (!disposed) options.onOnline?.();
  }

  function handleOffline() {
    if (!disposed) options.onOffline?.();
  }

  /** @param {any} target @param {string} type @param {(event: any) => void} handler @returns {void} */
  function listen(target, type, handler) {
    if (!target || typeof target.addEventListener !== 'function') return;
    if (scope && typeof scope.addEventListener === 'function') {
      scope.addEventListener(target, type, handler);
      return;
    }
    target.addEventListener(type, handler, { signal });
  }

  listen(doc, 'visibilitychange', handleVisibility);
  listen(win, 'pagehide', handlePageHide);
  listen(win, 'pageshow', handlePageShow);
  if (doc && doc !== win) {
    listen(doc, 'pagehide', handlePageHide);
    listen(doc, 'pageshow', handlePageShow);
  }
  listen(win, 'blur', handleBlur);
  listen(win, 'focus', handleFocus);
  listen(win, 'resize', handleResize);
  listen(win, 'online', handleOnline);
  listen(win, 'offline', handleOffline);

  function dispose() {
    if (disposed) return;
    disposed = true;
    lastPageHideEvent = null;
    lastPageShowEvent = null;
    controller.abort();
  }

  if (scope && typeof scope.addCleanup === 'function') {
    scope.addCleanup(dispose);
  }

  return Object.freeze({
    isHidden: () => hidden,
    probeInitialVisibility: () => setHidden(readHidden()),
    triggerHide: () => setHidden(true),
    triggerShow: () => setHidden(false),
    dispose,
  });
}

/**
 * Exact Pack 5 `paceFrame` deadline-advance scheduler: first step unpaced,
 * sub-period frames are skipped, stalls re-anchor without catch-up bursts, and
 * in-phase frames advance by one fixed period.
 * @param {{
 *   minPeriodMs?: number,
 *   now: () => number,
 *   requestFrame: (callback: (ts: number) => void) => any,
 *   cancelFrame: (handle: any) => void,
 *   onStep: () => void,
 * }} options
 * @returns {{
 *   start: () => void,
 *   stop: () => void,
 *   stepNow: (nowMs?: number) => boolean,
 *   resetAnchor: () => void,
 *   isRunning: () => boolean,
 *   lastAnchor: () => number,
 * }}
 */
export function createDeadlineRafLoop({ minPeriodMs = 33, now, requestFrame, cancelFrame, onStep }) {
  const period = Number.isFinite(minPeriodMs) && minPeriodMs > 0 ? minPeriodMs : 33;
  let running = false;
  /** @type {any} */
  let handle = null;
  let anchored = false;
  let lastTs = 0;

  /** @param {number} nowMs @returns {boolean} */
  function advance(nowMs) {
    if (!anchored) {
      anchored = true;
      lastTs = nowMs;
      onStep();
      return true;
    }
    const delta = nowMs - lastTs;
    if (delta < period) return false;
    if (delta >= period * 2) lastTs = nowMs;
    else lastTs += period;
    onStep();
    return true;
  }

  /** @param {number} ts @returns {void} */
  function onFrame(ts) {
    handle = null;
    if (!running) return;
    advance(Number.isFinite(ts) ? ts : now());
    schedule();
  }

  function schedule() {
    if (!running) return;
    handle = requestFrame(onFrame);
  }

  function start() {
    if (running) return;
    running = true;
    schedule();
  }

  function stop() {
    if (!running && handle === null) return;
    running = false;
    if (handle !== null) {
      const pending = handle;
      handle = null;
      cancelFrame(pending);
    }
  }

  return Object.freeze({
    start,
    stop,
    stepNow: (nowMs = now()) => advance(Number.isFinite(nowMs) ? nowMs : now()),
    resetAnchor: () => { anchored = false; lastTs = 0; },
    isRunning: () => running,
    lastAnchor: () => lastTs,
  });
}

/**
 * `setInterval` / `clearInterval` owner that re-arms only when the computed
 * period changes (and unrefs the timer when the runtime supports it).
 * @param {{
 *   getPeriodMs: () => number,
 *   setIntervalFn: (callback: () => void, periodMs: number) => any,
 *   clearIntervalFn: (handle: any) => void,
 *   onTick: () => void,
 * }} options
 * @returns {{
 *   start: () => boolean,
 *   stop: () => boolean,
 *   retime: () => boolean,
 *   isRunning: () => boolean,
 *   readonly currentPeriod: number | null,
 * }}
 */
export function createDynamicIntervalLoop({ getPeriodMs, setIntervalFn, clearIntervalFn, onTick }) {
  /** @type {any} */
  let handle = null;
  let running = false;
  /** @type {number | null} */
  let currentPeriodMs = null;

  function readPeriod() {
    const value = Number(getPeriodMs());
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  /** @param {number} periodMs @returns {void} */
  function arm(periodMs) {
    handle = setIntervalFn(onTick, periodMs);
    if (handle && typeof handle.unref === 'function') handle.unref();
    currentPeriodMs = periodMs;
  }

  function start() {
    if (running) return false;
    running = true;
    arm(readPeriod());
    return true;
  }

  function stop() {
    if (!running) return false;
    running = false;
    if (handle !== null) {
      const pending = handle;
      handle = null;
      clearIntervalFn(pending);
    }
    currentPeriodMs = null;
    return true;
  }

  function retime() {
    if (!running) return false;
    const periodMs = readPeriod();
    if (periodMs === currentPeriodMs) return false;
    if (handle !== null) clearIntervalFn(handle);
    arm(periodMs);
    return true;
  }

  return Object.freeze({
    start,
    stop,
    retime,
    isRunning: () => running,
    get currentPeriod() { return currentPeriodMs; },
  });
}
