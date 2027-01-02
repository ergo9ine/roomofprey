// @ts-check
/**
 * Classic host kernel (`ClassicHostKernel`): the shared async/event
 * lifetime scope for Classic (Packs 1-4) host stacks that are not tied
 * to a single pack. One kernel owns an `AbortController` whose signal
 * aborts every listener bound through `bindEvent`, the latest-wins
 * generation gate from `../primitives/async-guard.js`, and its serial
 * work queue; `dispose()` tears all three down idempotently.
 *
 * The async-guard primitives are imported from the sibling module
 * `../primitives/async-guard.js` with the exact contract:
 * `createLatestGate() -> { next(), isCurrent(token), invalidate(), current }`
 * and `createSerialQueue() -> { enqueue(fn), size }`. The local JSDoc
 * typedefs below pin that shape for checking before the sibling module
 * lands.
 */

import { createLatestGate, createSerialQueue } from '../primitives/async-guard.js';

/**
 * Latest-wins generation gate (`createLatestGate` in
 * `../primitives/async-guard.js`).
 *
 * @typedef {object} LatestGateLike
 * @property {() => any} next
 * @property {(token: any) => boolean} isCurrent
 * @property {() => void} invalidate
 * @property {any} current
 */

/**
 * Serial work queue (`createSerialQueue` in
 * `../primitives/async-guard.js`).
 *
 * @typedef {object} SerialQueueLike
 * @property {(fn: () => any) => any} enqueue
 * @property {number} size
 */

/**
 * Options accepted by `ClassicHostKernel.bindEvent`: standard
 * `addEventListener` options plus an optional caller signal that is
 * combined with the kernel signal via `AbortSignal.any`.
 *
 * @typedef {object} ClassicHostBindEventOptions
 * @property {boolean} [capture]
 * @property {boolean} [once]
 * @property {boolean} [passive]
 * @property {AbortSignal} [signal]
 */

/** Classic host-lifetime kernel: abort scope + latest gate + serial queue. */
export class ClassicHostKernel {
  #controller = new AbortController();

  /** @type {LatestGateLike} */
  #latestGate = /** @type {LatestGateLike} */ (/** @type {any} */ (createLatestGate()));

  /** @type {SerialQueueLike} */
  #serialQueue = /** @type {SerialQueueLike} */ (/** @type {any} */ (createSerialQueue()));

  #disposed = false;

  /** Abort signal for every listener bound through this kernel. */
  get signal() {
    return this.#controller.signal;
  }

  /** True once `dispose()` has run. */
  get disposed() {
    return this.#disposed;
  }

  /** Latest-wins generation gate owned by this kernel. */
  get latestGate() {
    return this.#latestGate;
  }

  /** Serial queue owned by this kernel. */
  get serialQueue() {
    return this.#serialQueue;
  }

  /**
   * Bind `listener` on `target` for `type`, passing the combined
   * options `{ ...opts, signal }` where `signal` is
   * `AbortSignal.any([kernel signal, opts.signal])` when the caller
   * supplied a signal, else the kernel signal alone — so `dispose()`
   * (or aborting the caller's own controller) removes the listener.
   * Returns an unsubscribe function that removes the listener.
   *
   * @param {any} target
   * @param {string} type
   * @param {(event: any) => void} listener
   * @param {ClassicHostBindEventOptions} [opts]
   * @returns {() => void}
   */
  bindEvent(target, type, listener, opts = {}) {
    if (!target || typeof target.addEventListener !== 'function') return () => {};
    const baseOpts = opts ?? {};
    /** @type {any} */
    const options = {
      ...baseOpts,
      signal: baseOpts.signal
        ? AbortSignal.any([this.#controller.signal, baseOpts.signal])
        : this.#controller.signal,
    };
    target.addEventListener(type, listener, options);
    return () => {
      if (typeof target.removeEventListener === 'function') target.removeEventListener(type, listener, options);
    };
  }

  /** Idempotent teardown: mark disposed, invalidate the gate, abort. */
  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#latestGate.invalidate();
    this.#controller.abort();
  }
}
